import { logReadError } from "../data/read";
import { citationIds, completeLines } from "./citations";
import { finalizeAnswer, idsIn } from "./answer";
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

const MAX_TOOL_ROUNDS = 3;
const MAX_TOOL_CALLS = 4;

export type ChatRunResult = ChatAnswer & {
  modelId: string;
  tools: string[];
  usage: { inputTokens: number; outputTokens: number };
  guardrail?: boolean;
};

export function normalizeHistory(history: ChatRequest["history"] = []) {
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

export async function runGroundedChat(input: {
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
      const citations = citationIds(sources, executed.sources);
      snippets.push(...executed.snippets);
      toolContents.push(executed.content);
      for (const id of idsIn(JSON.stringify(executed.content))) grounded.add(id);
      collectRecordUrls(executed.content, recordUrls);
      results.push({
        toolResult: {
          toolUseId: call.toolUseId,
          status: "success",
          content: { ...modelToolContent(executed.content), citations },
        },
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
  return {
    ...answer,
    outcome: "advice_refused",
    answer_markdown: VOTING_ADVICE_MARKDOWN,
    sources: [],
    refused: true,
  };
}
