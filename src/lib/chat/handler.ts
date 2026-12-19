import { citationLink } from "./ui";
import { comparisonAnswer } from "./compare";
import type { CompareService } from "../compare/service";
import { liveCompare } from "../compare/live";
import { randomUUID } from "node:crypto";
import { basePathFromEnv } from "../base-path";
import { createDynamoRepository, isLiveRepository, runWithReadAbort } from "../data/repository";
import { rosterCacheKey, rosterRead } from "../data/roster-cache";
import type { ApiRepository } from "../api/deps";
import { json } from "../api/http";
import { originFromRequest } from "../api/public-origin";
import { censusZipDistricts, type ZipDistrictHit } from "../geo/zip-districts";
import { isStateCode } from "../states";
import { fastAnswer } from "./fastpath";
import { resolveEntities } from "./resolve";
import {
  ALIGNMENT_DISABLED_MARKDOWN,
  answerAlignment,
} from "./alignment";
import {
  alignmentEnabled,
  CHAT_PROMPT_VERSION,
  chatBudgetMs,
  chatEnabled,
  coldAskBudgetMs,
} from "./config";
import { alignSourceAsOf } from "./freshness";
import { CHAT_TIMEOUT_MESSAGE, ChatUnavailableError, isAbortError, unavailableBody } from "./errors";
import { createBedrockConverse } from "./converse";
import {
  isAlignmentRequest,
  isSingleContestScope,
  chamberFromRaceId,
  stateFromRaceId,
  visitorQuestion,
  yearFromRaceId,
} from "./intent";
import { polishChatAnswer, type AnswerScope } from "./polish";
import { GOVERNMENT_ONLY_MARKDOWN, isOutOfScope, isVotingAdvice, VOTING_ADVICE_MARKDOWN } from "./prompt";
import { trustedClientAddress, type RateLimiter } from "./rate-limit";
import { createAiLimits, DAILY_LIMIT_MESSAGE } from "../limits/dynamo-limit";
import { parseChatRequest } from "./request";
import { limitAnswerToRaceScope } from "./scope";
import { runGroundedChat } from "./run";
import { stripThinking } from "./thinking";
import type { ChatAnswer, ChatRequest, ConverseFn } from "./types";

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
      (signal) => runWithReadAbort(signal, () => answerChat(request, parsed.value, deps, {
        origin, started, deadline, signal,
      })),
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
      const answer = await answerAlignment({
        request: asked,
        ctx: chatCtx(deps, now, siteRoot, asked),
      });
      if ("unavailable" in answer) {
        return json({ error: "unavailable", message: answer.message }, 503);
      }
      logOutcome({
        refused: answer.refused,
        tools: ["alignment"],
        latencyMs: Date.now() - started,
        mode: "alignment",
      });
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
    return json(
      { error: "rate_limited", message: DAILY_LIMIT_MESSAGE },
      429,
      { "Retry-After": String(daily.retryAfterSeconds) },
    );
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
    sources: polished.sources
      .filter((source) => citationLink(source.url, { origin }))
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
  return coldAskBudgetMs({
    configured,
    bootedAt: processBootedAt,
    now: Date.now(),
    firstRequest,
  });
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
  return {
    ...(cycle != null ? { cycle } : {}),
    ...(office ? { office } : {}),
    ...(state ? { state } : {}),
  };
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
  console.info(
    JSON.stringify({
      event: "candate.chat",
      promptVersion: CHAT_PROMPT_VERSION,
      ...fields,
    }),
  );
}
