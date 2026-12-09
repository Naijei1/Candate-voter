import { logReadError } from "../data/read";
import { finalizeAnswer, idsIn, parseModelAnswer } from "./answer";
import { CHAT_MAX_TOKENS, chatModelId } from "./config";
import { textOf, toolUses } from "./converse";
import {
  CHAT_INCOMPLETE_MESSAGE,
  CHAT_MODEL_UNAVAILABLE_MESSAGE,
  CHAT_TIMEOUT_MESSAGE,
  ChatUnavailableError,
} from "./errors";
import { CHAT_SYSTEM_PROMPT, GOVERNMENT_ONLY_MARKDOWN, userPrompt, VOTING_ADVICE_MARKDOWN } from "./prompt";
import { executeChatTool, modelToolContent, type ToolContext } from "./tools";
import { visitorQuestion } from "./intent";
import { affiliationSubject } from "./party-affiliation";
import { groundPartyClaims, missingRecordCall } from "./party-grounding";
import type { ChatAnswer, ChatMessage, ChatRequest, ChatSource, ConverseFn } from "./types";

export { ChatUnavailableError } from "./errors";

/** At most two tool turns, then one answer turn. A fourth model call is not started. */
const MAX_TOOL_ROUNDS = 3;
/** Tool calls executed in one request. Further calls in that turn get an error result. */
const MAX_TOOL_CALLS = 4;

export type ChatRunResult = ChatAnswer & {
  modelId: string;
  tools: string[];
  usage: { inputTokens: number; outputTokens: number };
  /** The Bedrock Guardrail blocked this turn. */
  guardrail?: boolean;
};

export async function runGroundedChat(input: {
  request: ChatRequest;
  ctx: ToolContext;
  env: Record<string, string | undefined>;
  converse: ConverseFn;
  /** Epoch ms. The handler sets this from the Ask budget. */
  deadlineMs?: number;
  /** Fires with the Ask budget so a cold read cannot outlive the browser abort. */
  signal?: AbortSignal;
}): Promise<ChatRunResult> {
  const modelId = chatModelId(input.env);
  const prompt = userPrompt(input.request);
  const messages: ChatMessage[] = [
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
  // Neutral factual party-affiliation questions ("What party is Bernie Sanders?")
  // use the guardrail version without the Partisan-Voting-Endorsement topic.
  // Every other guardrail check still applies to them.
  const affiliationOf = affiliationSubject(visitorQuestion(input.request.message));
  const skipPartisanTopic = affiliationOf != null;
  // Successful tool results of this turn. A party claim must be on one of them.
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
        guardrail: true,
      };
    }

    const calls = toolUses(response.message);
    // A reply cut off at the token cap is unusable only when it is a cut-off
    // tool call or there are no tool records to check it against. Otherwise the
    // model often wrote the full prose answer and then repeated it as JSON
    // until the cap; the leading prose is recovered below.
    if (
      response.stopReason === "max_tokens" &&
      (calls.length > 0 || records === 0 || textOf(response.message).trim().length === 0)
    ) {
      throw new ChatUnavailableError(CHAT_INCOMPLETE_MESSAGE, "incomplete");
    }
    messages.push({ role: "assistant", content: response.message.content });
    if (calls.length === 0) {
      let modelText = textOf(response.message);
      // Nova sometimes answers in prose instead of the required JSON. Remind it
      // once (without tools, so it cannot start another lookup) before falling
      // back to the prose itself.
      const needsRetry =
        response.stopReason !== "max_tokens" &&
        parseModelAnswer(modelText) == null &&
        records > 0 &&
        toolsCalled > 0;
      if (needsRetry) {
        const retried = await retryForJson({
          converse: input.converse,
          modelId,
          messages,
          deadlineMs: input.deadlineMs,
          signal: input.signal,
          skipPartisanTopic,
        });
        if (retried) {
          usage.inputTokens += retried.usage.inputTokens;
          usage.outputTokens += retried.usage.outputTokens;
          if (retried.text && parseModelAnswer(retried.text) != null) modelText = retried.text;
        }
      }
      const finalized = withoutVoteAdvice(
        finalizeAnswer({
          modelText,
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
      // Grounding rule: a party named for a factual affiliation question must be on
      // a record from this turn about the person or office asked about.
      if (affiliationOf != null) {
        // The model sometimes asks the wrong tool (the governor tool for a senator).
        // Fetch the one record call that holds the answer, so it is shown from records.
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
      return {
        ...answer,
        mode: "factual",
        modelId,
        tools: toolNames,
        usage,
        refreshedAt: await readRefreshedAt(input.ctx),
      };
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
            content: {
              error: "Lookup limit reached. Summarize the records you already have.",
            },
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
        results.push({
          toolResult: {
            toolUseId: call.toolUseId,
            status: "error",
            content: { error: executed.message },
          },
        });
        continue;
      }
      records += executed.records;
      for (const source of executed.sources) {
        if (!sources.some((item) => item.url === source.url)) sources.push(source);
      }
      snippets.push(...executed.snippets);
      toolContents.push(executed.content);
      for (const id of idsIn(JSON.stringify(executed.content))) grounded.add(id);
      collectRecordUrls(executed.content, recordUrls);
      results.push({
        toolResult: {
          toolUseId: call.toolUseId,
          status: "success",
          content: modelToolContent(executed.content),
        },
      });
    }
    messages.push({ role: "user", content: results });
  }

  throw new ChatUnavailableError(CHAT_INCOMPLETE_MESSAGE, "incomplete");
}

const JSON_REMINDER =
  'Your last reply was not in the required format. Reply again with one JSON object and no other text: {"answer_markdown":"string","sources":[{"title":"string","url":"string","as_of":"string"}],"refused":false,"mode":"factual"}. Keep the same facts; do not add anything new.';

/** One extra model call asking for the JSON shape. Null when it could not run. */
async function retryForJson(input: {
  converse: ConverseFn;
  modelId: string;
  messages: ChatMessage[];
  deadlineMs: number | undefined;
  signal: AbortSignal | undefined;
  skipPartisanTopic?: boolean;
}): Promise<{ text: string | null; usage: { inputTokens: number; outputTokens: number } } | null> {
  const remaining = remainingMs(input.deadlineMs);
  if (input.signal?.aborted || (remaining != null && remaining < 3_000)) return null;
  const last = input.messages[input.messages.length - 1];
  const retryMessages: ChatMessage[] = [
    ...input.messages,
    ...(last?.role === "user" ? [] : [{ role: "user" as const, content: [{ text: JSON_REMINDER }] }]),
  ];
  if (last?.role === "user") {
    retryMessages[retryMessages.length - 1] = { role: "user", content: [...last.content, { text: JSON_REMINDER }] };
  }
  try {
    const response = await input.converse({
      modelId: input.modelId,
      system: CHAT_SYSTEM_PROMPT,
      messages: retryMessages,
      maxTokens: CHAT_MAX_TOKENS,
      noTools: true,
      ...(input.skipPartisanTopic ? { skipPartisanTopic: true } : {}),
      ...converseSignal(input.signal, remaining),
    });
    const usage = { inputTokens: response.usage?.inputTokens ?? 0, outputTokens: response.usage?.outputTokens ?? 0 };
    if (response.stopReason === "guardrail_intervened") return null;
    return { text: textOf(response.message), usage };
  } catch {
    return null;
  }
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

function withoutVoteAdvice<T extends { answer_markdown: string; sources: ChatAnswer["sources"]; refused: boolean }>(
  answer: T,
): T {
  if (!/\bvote for\b/i.test(answer.answer_markdown)) return answer;
  return {
    ...answer,
    answer_markdown: VOTING_ADVICE_MARKDOWN,
    sources: [],
    refused: true,
  };
}
