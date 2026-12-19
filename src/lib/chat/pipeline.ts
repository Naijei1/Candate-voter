import { parseCycle } from "../data/cycles";
import { isPostalState } from "../data/states";
import { isResourceId } from "../api/ids";
import { type ChatRequest, type ChatAnswer, type ChatMessage, type ChatSource, type ConverseFn } from "./types";
import { logReadError } from "../data/read";
import { citationIds, completeLines, finalizeAnswer, idsIn, groundPartyClaims, missingRecordCall, ALIGNMENT_DISABLED_MARKDOWN, answerAlignment } from "./compose";
import { CHAT_MAX_TOKENS, chatModelId, alignmentEnabled, CHAT_PROMPT_VERSION, chatBudgetMs, chatEnabled, coldAskBudgetMs, stripThinking } from "./config";
import { textOf, toolUses, createBedrockConverse } from "./converse";
import { CHAT_INCOMPLETE_MESSAGE, CHAT_MODEL_UNAVAILABLE_MESSAGE, CHAT_TIMEOUT_MESSAGE, ChatUnavailableError, citationLink, isAbortError, unavailableBody } from "./ui";
import { CHAT_SYSTEM_PROMPT, GOVERNMENT_ONLY_MARKDOWN, userPrompt, VOTING_ADVICE_MARKDOWN, isOutOfScope, isVotingAdvice } from "./prompt";
import { executeChatTool, modelToolContent, type ToolContext } from "./tools";
import { visitorQuestion, resolveEntities, isAlignmentRequest, isSingleContestScope, chamberFromRaceId, stateFromRaceId, yearFromRaceId, limitAnswerToRaceScope } from "./routing";
import { affiliationSubject } from "./party-affiliation";
import { comparisonAnswer } from "./compare";
import { type CompareService } from "../compare/service";
import { liveCompare } from "../compare/live";
import { randomUUID } from "node:crypto";
import { basePathFromEnv } from "../base-path";
import { createDynamoRepository, isLiveRepository, runWithReadAbort } from "../data/repository";
import { rosterCacheKey, rosterRead } from "../data/roster-cache";
import { type ApiRepository } from "../api/deps";
import { json } from "../api/http";
import { originFromRequest } from "../api/public-origin";
import { censusZipDistricts, type ZipDistrictHit } from "../geo/zip-districts";
import { isStateCode } from "../states";
import { fastAnswer } from "./fastpath";
import { alignSourceAsOf } from "./freshness";
import { polishChatAnswer, type AnswerScope } from "./polish";
import { trustedClientAddress, type RateLimiter } from "./rate-limit";
import { createAiLimits, DAILY_LIMIT_MESSAGE } from "../limits/dynamo-limit";

const ZIP = /^(\d{5})(?:-\d{4})?$/;

const THREAD_ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,80}$/;
const MAX_MESSAGE = 2000;

type ParseChatResult =
  | { ok: true; value: ChatRequest }
  | { ok: false; message: string };

export function parseChatRequest(body: unknown): ParseChatResult {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, message: "Request body must be a JSON object" };
  }
  const record = body as Record<string, unknown>;

  if (typeof record.message !== "string") {
    return { ok: false, message: "message must be a string from 1 to 2000 characters" };
  }
  const message = record.message;
  if (message.trim().length === 0 || message.length > MAX_MESSAGE) {
    return { ok: false, message: "message must be a string from 1 to 2000 characters" };
  }

  const raceId = optionalId(record, "raceId");
  if (!raceId.ok) return raceId;
  const candidateId = optionalId(record, "candidateId");
  if (!candidateId.ok) return candidateId;

  const cycleField = readYearField(record, "cycle");
  if (!cycleField.ok) return cycleField;
  const yearField = readYearField(record, "year");
  if (!yearField.ok) return yearField;
  if (
    cycleField.value != null &&
    yearField.value != null &&
    cycleField.value !== yearField.value
  ) {
    return { ok: false, message: "year and cycle must match" };
  }
  const cycle = yearField.value ?? cycleField.value;

  if (cycle != null && raceId.value) {
    const raceYear = /^(\d{4})-/.exec(raceId.value);
    if (raceYear?.[1] && Number(raceYear[1]) !== cycle) {
      return { ok: false, message: "raceId year must match year" };
    }
  }

  let threadId: string | undefined;
  if ("threadId" in record && record.threadId != null) {
    if (typeof record.threadId !== "string" || !THREAD_ID.test(record.threadId)) {
      return { ok: false, message: "threadId is invalid" };
    }
    threadId = record.threadId;
  }

  const state = readStateField(record);
  if (!state.ok) return state;
  const zip = readZipField(record);
  if (!zip.ok) return zip;

  const history: NonNullable<ChatRequest["history"]> = [];
  if (record.history !== undefined) {
    if (!Array.isArray(record.history)) return { ok: false, message: "Invalid history" };
    for (const turn of record.history.slice(-8)) {
      if (!turn || !["user", "assistant"].includes(turn.role) || typeof turn.text !== "string") return { ok: false, message: "Invalid history turn" };
      if (turn.text.trim()) history.push({ role: turn.role, text: turn.text.trim().slice(0, 1000) });
    }
  }
  return {
    ok: true,
    value: {
      message,
      ...(history.length ? { history } : {}),
      ...(raceId.value ? { raceId: raceId.value } : {}),
      ...(candidateId.value ? { candidateId: candidateId.value } : {}),
      ...(cycle != null ? { cycle } : {}),
      ...(state.value ? { state: state.value } : {}),
      ...(zip.value ? { zip: zip.value } : {}),
      ...(threadId ? { threadId } : {}),
    },
  };
}

function readStateField(
  record: Record<string, unknown>,
): { ok: true; value?: string } | { ok: false; message: string } {
  if (!("state" in record) || record.state == null) return { ok: true };
  if (typeof record.state !== "string") {
    return { ok: false, message: "state must be a two-letter postal code" };
  }
  const trimmed = record.state.trim();
  if (!trimmed) return { ok: true };
  const postal = trimmed.toUpperCase();
  if (!isPostalState(postal)) {
    return { ok: false, message: "state must be a two-letter postal code" };
  }
  return { ok: true, value: postal };
}

function readZipField(
  record: Record<string, unknown>,
): { ok: true; value?: string } | { ok: false; message: string } {
  if (!("zip" in record) || record.zip == null) return { ok: true };
  if (typeof record.zip !== "string") {
    return { ok: false, message: "zip must be a 5-digit ZIP code" };
  }
  const trimmed = record.zip.trim();
  if (!trimmed) return { ok: true };
  const match = ZIP.exec(trimmed);
  const zip = match?.[1];
  if (!zip) return { ok: false, message: "zip must be a 5-digit ZIP code" };
  return { ok: true, value: zip };
}

function readYearField(
  record: Record<string, unknown>,
  key: "year" | "cycle",
): { ok: true; value?: number } | { ok: false; message: string } {
  if (!(key in record) || record[key] == null) return { ok: true };
  const value = record[key];
  if (typeof value !== "number" || !Number.isInteger(value)) {
    return { ok: false, message: `${key} must be an integer from 1980 to 2100` };
  }
  const parsed = parseCycle(String(value));
  if (parsed == null) {
    return { ok: false, message: `${key} must be an integer from 1980 to 2100` };
  }
  return { ok: true, value: parsed };
}

function optionalId(
  record: Record<string, unknown>,
  key: "raceId" | "candidateId",
): { ok: true; value?: string } | { ok: false; message: string } {
  if (!(key in record) || record[key] == null) return { ok: true };
  const value = record[key];
  if (typeof value !== "string" || !isResourceId(value)) {
    return { ok: false, message: `${key} is invalid` };
  }
  return { ok: true, value };
}

export { ChatUnavailableError } from "./ui";

const MAX_TOOL_ROUNDS = 3;
const MAX_TOOL_CALLS = 4;

type ChatRunResult = ChatAnswer & {
  modelId: string;
  tools: string[];
  usage: { inputTokens: number; outputTokens: number };
  guardrail?: boolean;
};

function normalizeHistory(history: ChatRequest["history"] = []) {
  const turns: NonNullable<ChatRequest["history"]> = [];
  for (const { role, text } of history) {
    const last = turns.at(-1);
    if (!text.trim() || (!last && role === "assistant")) continue;
    if (last?.role === role) last.text += "\n\n" + text;
    else turns.push({ role, text });
  }
  if (turns.at(-1)?.role === "user") turns.pop();
  return turns;
}

async function runGroundedChat(input: {
  request: ChatRequest;
  ctx: ToolContext;
  env: Record<string, string | undefined>;
  converse: ConverseFn;
  deadlineMs?: number;
  signal?: AbortSignal;
}): Promise<ChatRunResult> {
  const modelId = chatModelId(input.env);
  const prompt = userPrompt(input.request);
  const messages: ChatMessage[] = [
    ...normalizeHistory(input.request.history).map(({ role, text }) => ({ role, content: [{ text }] })),
    { role: "user", content: [{ text: prompt }] },
  ];
  const grounded = idsIn(prompt);
  const sources: ChatSource[] = [];
  const recordUrls = new Set<string>();
  const snippets: string[] = [];
  const toolNames: string[] = [];
  let records = 0;
  let toolsCalled = 0;
  const usage = { inputTokens: 0, outputTokens: 0 };
  let executedTools = 0;
  const affiliationOf = affiliationSubject(visitorQuestion(input.request.message));
  const skipPartisanTopic = affiliationOf != null;
  const toolContents: Record<string, unknown>[] = [];

  for (let round = 0; round < MAX_TOOL_ROUNDS; round += 1) {
    const remaining = remainingMs(input.deadlineMs);
    if (input.signal?.aborted || (remaining != null && remaining < 500)) {
      throw new ChatUnavailableError(CHAT_TIMEOUT_MESSAGE, "timeout");
    }
    let response;
    try {
      response = await input.converse({
        modelId,
        system: CHAT_SYSTEM_PROMPT,
        messages,
        maxTokens: CHAT_MAX_TOKENS,
        ...(skipPartisanTopic ? { skipPartisanTopic: true } : {}),
        ...converseSignal(input.signal, remaining),
      });
    } catch (error) {
      if (error instanceof ChatUnavailableError) throw error;
      if (isDeadlineError(error)) {
        throw new ChatUnavailableError(CHAT_TIMEOUT_MESSAGE, "timeout");
      }
      const name = error instanceof Error ? error.name : "Error";
      console.error(`Bedrock Converse failed: ${name}`);
      throw new ChatUnavailableError(CHAT_MODEL_UNAVAILABLE_MESSAGE, "model_unavailable");
    }

    usage.inputTokens += response.usage?.inputTokens ?? 0;
    usage.outputTokens += response.usage?.outputTokens ?? 0;

    if (response.stopReason === "guardrail_intervened") {
      return {
        answer_markdown: GOVERNMENT_ONLY_MARKDOWN,
        sources: [],
        refused: true,
        mode: "factual",
        modelId,
        tools: toolNames,
        usage,
        outcome: "out_of_scope",
        guardrail: true,
      };
    }

    const calls = toolUses(response.message);
    if (
      response.stopReason === "max_tokens" &&
      (calls.length > 0 || records === 0 || textOf(response.message).trim().length === 0)
    ) {
      throw new ChatUnavailableError(CHAT_INCOMPLETE_MESSAGE, "incomplete");
    }
    messages.push({ role: "assistant", content: response.message.content });
    if (calls.length === 0) {
      const text = textOf(response.message);
      const modelText = response.stopReason === "max_tokens" ? completeLines(text) : text;
      const finalized = withoutVoteAdvice(
        finalizeAnswer({
          modelText,
          root: input.ctx.root,
          toolRecords: records,
          toolSources: sources,
          recordUrls: [...recordUrls],
          snippets,
          groundedText: [...grounded].join(" "),
          toolsCalled,
          acceptProse: true,
          ...(toolNames.length > 0 && toolNames.every((name) => name === "get_us_history")
            ? { summaryLead: "From THE VOTE's U.S. history records:" }
            : toolNames.length > 0 && toolNames.every((name) => name === "get_state_executives")
              ? { summaryLead: "From THE VOTE's governor records (National Governors Association):" }
              : {}),
        }),
      );
      if (affiliationOf != null) {
        const backstop = missingRecordCall(affiliationOf, toolContents);
        if (backstop) {
          const fetched = await executeChatTool(backstop.tool, backstop.input, input.ctx);
          if (fetched.ok && fetched.records > 0) {
            toolContents.push(fetched.content);
            for (const source of fetched.sources) if (!sources.some((item) => item.url === source.url)) sources.push(source);
            toolNames.push(backstop.tool);
          }
        }
      }
      const answer =
        affiliationOf != null
          ? groundPartyClaims({ subject: affiliationOf, answer: finalized, contents: toolContents, sources })
          : finalized;
      return { ...answer, mode: "factual", modelId, tools: toolNames, usage, refreshedAt: await readRefreshedAt(input.ctx) };
    }

    const results: ChatMessage["content"] = [];
    for (const call of calls) {
      toolsCalled += 1;
      toolNames.push(call.name);
      if (executedTools >= MAX_TOOL_CALLS) {
        results.push({
          toolResult: {
            toolUseId: call.toolUseId,
            status: "error",
            content: { error: "Lookup limit reached. Summarize the records you already have." },
          },
        });
        continue;
      }
      executedTools += 1;
      const executed = await executeChatTool(call.name, call.input, input.ctx);
      if (!executed.ok) {
        if (executed.unavailable) {
          throw new ChatUnavailableError(executed.message);
        }
        results.push({ toolResult: { toolUseId: call.toolUseId, status: "error", content: { error: executed.message } } });
        continue;
      }
      records += executed.records;
      const citations = citationIds(sources, executed.sources);
      snippets.push(...executed.snippets);
      toolContents.push(executed.content);
      for (const id of idsIn(JSON.stringify(executed.content))) grounded.add(id);
      collectRecordUrls(executed.content, recordUrls);
      results.push({
        toolResult: { toolUseId: call.toolUseId, status: "success", content: { ...modelToolContent(executed.content), citations } },
      });
    }
    messages.push({ role: "user", content: results });
  }

  throw new ChatUnavailableError(CHAT_INCOMPLETE_MESSAGE, "incomplete");
}

function converseSignal(
  parent: AbortSignal | undefined,
  remaining: number | null,
): { signal?: AbortSignal } {
  const timeout = remaining != null ? AbortSignal.timeout(Math.max(1, remaining)) : undefined;
  if (parent && timeout) return { signal: AbortSignal.any([parent, timeout]) };
  const signal = parent ?? timeout;
  return signal ? { signal } : {};
}

function remainingMs(deadlineMs: number | undefined): number | null {
  if (deadlineMs == null) return null;
  return deadlineMs - Date.now();
}

function isDeadlineError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  return error.name === "AbortError" || error.name === "TimeoutError";
}

async function readRefreshedAt(ctx: ToolContext): Promise<string | null> {
  try {
    return (await ctx.repo.getWatermark())?.updatedAt ?? null;
  } catch (error) {
    logReadError("getWatermark", error);
    return null;
  }
}

function collectRecordUrls(value: unknown, into: Set<string>): void {
  if (!value || typeof value !== "object") return;
  if (Array.isArray(value)) {
    for (const item of value) collectRecordUrls(item, into);
    return;
  }
  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    if (
      (key === "sourceUrl" || key === "url") &&
      typeof child === "string" &&
      /^https:\/\//i.test(child)
    ) {
      into.add(child);
      continue;
    }
    collectRecordUrls(child, into);
  }
}

export function withoutVoteAdvice<T extends { answer_markdown: string; sources: ChatAnswer["sources"]; refused: boolean }>(
  answer: T,
): T {
  if (!/(?:\b(?:you should|you must|i recommend|we recommend)\s+(?:vote|voting) for\b|\b(?:i|we) endorse\b|(?:^|[.!?]\s+)vote for\s+\S|\bvote for [^.!?\n]+ to win\b)/im.test(answer.answer_markdown)) return answer;
  return { ...answer, outcome: "advice_refused", answer_markdown: VOTING_ADVICE_MARKDOWN, sources: [], refused: true };
}

export type ChatDeps = {
  env: Record<string, string | undefined>;
  now?: Date;
  repository: () => ApiRepository;
  converse?: ConverseFn;
  rateLimiter?: RateLimiter;
  compare?: CompareService;
  dailyLimiter?: RateLimiter;
  siteRoot?: string;
  budgetMs?: number;
  lookupZip?: (zip: string) => Promise<ZipDistrictHit | null>;
};

export function liveChatDeps(
  env: Record<string, string | undefined> = process.env,
): ChatDeps {
  const limits = createAiLimits(env);
  return {
    env,
    rateLimiter: limits.perIp,
    dailyLimiter: limits.daily,
    compare: liveCompare,
    repository: () => createDynamoRepository(),
    converse: createBedrockConverse(env),
    lookupZip: censusZipDistricts,
  };
}

export async function postChat(request: Request, deps: ChatDeps): Promise<Response> {
  const origin = deps.siteRoot ? new URL(deps.siteRoot).origin : originFromRequest(request);
  const started = Date.now();
  if (request.method !== "POST") {
    return json({ error: "bad_request", message: "Use POST" }, 400);
  }

  const declared = request.headers.get("content-length");
  if (declared && /^\d+$/.test(declared) && Number(declared) > 16_384) {
    return json({ error: "bad_request", message: "Request body is too large" }, 400);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ error: "bad_request", message: "Request body must be JSON" }, 400);
  }

  const parsed = parseChatRequest(body);
  if (!parsed.ok) {
    return json({ error: "bad_request", message: parsed.message }, 400);
  }

  const deadline = started + budgetMs(deps);
  try {
    return await withBudget(
      (signal) => runWithReadAbort(signal, () => answerChat(request, parsed.value, deps, { origin, started, deadline, signal })),
      deadline - Date.now(),
    );
  } catch (error) {
    return json(unavailableBody(error), 503);
  }
}

async function answerChat(
  request: Request,
  parsed: ChatRequest,
  deps: ChatDeps,
  { origin, started, deadline, signal }: { origin: string; started: number; deadline: number; signal: AbortSignal },
): Promise<Response> {
  const now = deps.now ?? new Date();
  const limiter = deps.rateLimiter ?? createAiLimits(deps.env).perIp;
  const decision = await limiter.take(trustedClientAddress(request), now.getTime());
  signal.throwIfAborted();
  if (!decision.ok) {
    return json(
      { error: "rate_limited", message: "Too many chat requests. Try again later." },
      429,
      { "Retry-After": String(decision.retryAfterSeconds) },
    );
  }

  if (!chatEnabled(deps.env)) {
    return json({ error: "unavailable", message: "Chat is disabled" }, 503);
  }

  const threadId = parsed.threadId ?? randomUUID();
  const refuse = (answer_markdown: string, outcome: ChatAnswer["outcome"] = "no_match") => {
    logOutcome({ refused: true, tools: [], latencyMs: Date.now() - started, mode: "factual" });
    return json(chatBody({ answer_markdown, outcome, sources: [], refused: true, mode: "factual" }, threadId, parsed.message, parsed, origin));
  };
  if (isVotingAdvice(parsed.message)) return refuse(VOTING_ADVICE_MARKDOWN, "advice_refused");
  if (isOutOfScope(visitorQuestion(parsed.message))) return refuse(GOVERNMENT_ONLY_MARKDOWN, "out_of_scope");

  const asked = await withZipDistricts(resolveEntities(parsed.message, parsed), deps);
  signal.throwIfAborted();

  const fast = await fastAnswer(asked, chatCtx(deps, now, origin, asked));
  if (fast) {
    logOutcome({ refused: fast.refused, tools: [], latencyMs: Date.now() - started, mode: "factual" });
    return json(chatBody(fast, threadId, asked.message, asked, origin, false));
  }
  const comparison = await comparisonAnswer(asked, trustedClientAddress(request), deps.compare);
  if (comparison) {
    logOutcome({ refused: false, tools: ["compare"], latencyMs: Date.now() - started, mode: "factual" });
    if (comparison.status === 429) {
      return json({ error: "rate_limited", message: "Too many requests. Try again later." }, 429, comparison.headers);
    }
    return json(chatBody(comparison.answer, threadId, asked.message, asked, origin, false));
  }

  const siteRoot =
    deps.siteRoot ??
    `${originFromRequest(request)}${basePathFromEnv(deps.env)}`;

  if (isAlignmentRequest(asked.message)) {
    if (!alignmentEnabled(deps.env)) return refuse(ALIGNMENT_DISABLED_MARKDOWN);
    try {
      const answer = await answerAlignment({ request: asked, ctx: chatCtx(deps, now, siteRoot, asked) });
      if ("unavailable" in answer) {
        return json({ error: "unavailable", message: answer.message }, 503);
      }
      logOutcome({ refused: answer.refused, tools: ["alignment"], latencyMs: Date.now() - started, mode: "alignment" });
      return json(chatBody(answer, threadId, asked.message, asked, origin));
    } catch (error) {
      const name = error instanceof Error ? error.name : "Error";
      console.error(`Alignment lookup failed: ${name}`);
      return json({ error: "unavailable", message: "Filing records are unavailable." }, 503);
    }
  }

  const daily = await (deps.dailyLimiter ?? createAiLimits(deps.env).daily).take("daily", deps.now?.getTime() ?? Date.now());
  signal.throwIfAborted();
  if (!daily.ok) {
    return json({ error: "rate_limited", message: DAILY_LIMIT_MESSAGE }, 429, { "Retry-After": String(daily.retryAfterSeconds) });
  }
  const answer = await runGroundedChat({
    request: asked,
    env: deps.env,
    converse: deps.converse ?? createBedrockConverse(deps.env),
    deadlineMs: deadline,
    signal,
    ctx: chatCtx(deps, now, siteRoot, asked),
  });
  logOutcome({
    refused: answer.refused,
    tools: answer.tools,
    latencyMs: Date.now() - started,
    modelId: answer.modelId,
    inputTokens: answer.usage.inputTokens,
    outputTokens: answer.usage.outputTokens,
    ...(answer.guardrail ? { guardrail: true } : {}),
  });
  return json(chatBody(answer, threadId, asked.message, asked, origin));
}

function chatBody(
  answer: ChatAnswer,
  threadId: string,
  priorMessage: string,
  asked: ChatRequest,
  origin: string,
  applyPageScope = true,
) {
  const visible = { ...answer, answer_markdown: stripThinking(answer.answer_markdown) };
  const pageScope = applyPageScope && !historyOnly(answer);
  const prepared = polishChatAnswer(visible, priorMessage, pageScope ? answerScope(asked) : undefined);
  const polished = pageScope ? limitAnswerToRaceScope(prepared, asked) : prepared;
  const refreshedAt = historyOnly(answer) ? undefined : polished.refreshedAt;
  return {
    answer_markdown: polished.answer_markdown,
    sources: polished.sources .filter((source) => citationLink(source.url, { origin }))
      .map((source) => alignSourceAsOf(source, refreshedAt)),
    context: { state: asked.state, raceId: asked.raceId, cycle: asked.cycle, zip: asked.zip },
    outcome: answer.outcome ?? (polished.refused ? "no_match" : "answered"),
    ...(answer.suggestions ? { suggestions: answer.suggestions } : {}),
    refused: polished.refused,
    mode: polished.mode ?? "factual",
    threadId,
    ...(refreshedAt !== undefined ? { refreshedAt } : {}),
  };
}

function historyOnly(answer: ChatAnswer): boolean {
  const tools = (answer as { tools?: readonly string[] }).tools;
  return Array.isArray(tools) && tools.length > 0 && tools.every((name) => name === "get_us_history");
}

const processBootedAt = Date.now();
let firstAskBudget = true;

function budgetMs(deps: ChatDeps): number {
  const configured = deps.budgetMs ?? chatBudgetMs(deps.env);
  if (deps.budgetMs != null) return configured;
  const firstRequest = firstAskBudget;
  firstAskBudget = false;
  return coldAskBudgetMs({ configured, bootedAt: processBootedAt, now: Date.now(), firstRequest });
}

function askRepository(repo: ApiRepository): ApiRepository {
  if (!isLiveRepository(repo)) return repo;
  return {
    listRacesByCycle: (cycle) => repo.listRacesByCycle(cycle),
    getRace: (raceId) => rosterRead(rosterCacheKey("race", raceId), () => repo.getRace(raceId)),
    getCandidate: (candidateId) => repo.getCandidate(candidateId),
    listCandidatesForRace: (raceId) =>
      rosterRead(rosterCacheKey("candidates", raceId), () => repo.listCandidatesForRace(raceId)),
    listFilingsForCandidate: (candidateId) => repo.listFilingsForCandidate(candidateId),
    getWatermark: () => rosterRead(rosterCacheKey("watermark"), () => repo.getWatermark()),
  };
}

function chatCtx(deps: ChatDeps, now: Date, siteRoot: string, asked: ChatRequest) {
  const root = (deps.siteRoot ?? siteRoot).replace(/\/+$/, "");
  const state = asked.state ?? stateFromRaceId(asked.raceId) ?? undefined;
  const cycle = asked.cycle ?? yearFromRaceId(asked.raceId) ?? undefined;
  const locked = isSingleContestScope(asked);
  const office = locked ? chamberFromRaceId(asked.raceId) ?? undefined : undefined;
  return {
    lookupZip: deps.lookupZip,
    repo: askRepository(deps.repository()),
    env: deps.env,
    now,
    root,
    ...(cycle != null ? { cycle } : {}),
    ...(state ? { state } : {}),
    ...(asked.zip ? { zip: asked.zip } : {}),
    ...(locked && asked.raceId ? { raceId: asked.raceId } : {}),
    ...(office ? { office } : {}),
  };
}

function answerScope(asked: ChatRequest): AnswerScope | undefined {
  const locked = isSingleContestScope(asked);
  const office = locked ? chamberFromRaceId(asked.raceId) ?? undefined : undefined;
  const cycle = asked.cycle ?? yearFromRaceId(asked.raceId) ?? undefined;
  const state = asked.state ?? stateFromRaceId(asked.raceId) ?? undefined;
  if (cycle == null && !office && !state) return undefined;
  return { ...(cycle != null ? { cycle } : {}), ...(office ? { office } : {}), ...(state ? { state } : {}) };
}

async function withZipDistricts(asked: ChatRequest, deps: ChatDeps): Promise<ChatRequest> {
  if (!asked.zip || (asked.state && asked.districts?.length)) return asked;
  if (asked.candidateId || stateFromRaceId(asked.raceId)) return asked;
  const lookup = deps.lookupZip ?? censusZipDistricts;
  try {
    const hit = await lookup(asked.zip);
    if (!hit || !isStateCode(hit.state) || (asked.state && asked.state !== hit.state)) return asked;
    const districts = hit.districts.map(d => d.padStart(2, "0"));
    return resolveEntities(asked.message, { ...asked, state: hit.state, districts });
  } catch (error) {
    const name = error instanceof Error ? error.name : "Error";
    console.error(`ZIP context lookup failed: ${name}`);
    return asked;
  }
}

function withBudget<T>(
  work: (signal: AbortSignal) => Promise<T>,
  budget: number,
): Promise<T> {
  if (budget <= 0) return Promise.reject(new ChatUnavailableError(CHAT_TIMEOUT_MESSAGE, "timeout"));
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let settled = false;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      if (settled) return;
      controller.abort();
      reject(new ChatUnavailableError(CHAT_TIMEOUT_MESSAGE, "timeout"));
    }, budget);
  });
  const promise = work(controller.signal);
  const guarded = promise.then(
    (value) => {
      settled = true;
      return value;
    },
    (error: unknown) => {
      settled = true;
      if (controller.signal.aborted || isAbortError(error)) {
        throw new ChatUnavailableError(CHAT_TIMEOUT_MESSAGE, "timeout");
      }
      throw error;
    },
  );
  void guarded.catch(() => {});
  return Promise.race([guarded, timeout]).finally(() => {
    settled = true;
    if (timer) clearTimeout(timer);
  });
}

function logOutcome(fields: Record<string, unknown>): void {
  console.info(JSON.stringify({ event: "candate.chat", promptVersion: CHAT_PROMPT_VERSION, ...fields }));
}
