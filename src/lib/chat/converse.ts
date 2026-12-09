import {
  BedrockRuntimeClient,
  ConverseCommand,
  type ContentBlock,
  type ConverseCommandInput,
  type InferenceConfiguration,
  type Message,
  type Tool,
} from "@aws-sdk/client-bedrock-runtime";
import type { DocumentType } from "@smithy/types";
import { bedrockMaxAttempts, CHAT_MAX_TOKENS, guardrailSettings, isNovaModel, noPartisanGuardrailVersion, type GuardrailSettings } from "./config";
import { stripThinking } from "./thinking";
import { CHAT_TOOL_SPECS } from "./tools";
import type { ChatContentBlock, ChatMessage, ConverseFn, ConverseResponse } from "./types";

const bedrockTools = CHAT_TOOL_SPECS.map((tool) => ({
  toolSpec: {
    name: tool.name,
    description: tool.description,
    inputSchema: { json: tool.inputSchema },
  },
})) as Tool[];

/**
 * Bedrock credentials come from the default provider chain (the Amplify
 * compute role in production). This function does not read an API key.
 */
export function createBedrockConverse(
  env: Record<string, string | undefined> = process.env,
): ConverseFn {
  const region =
    env.AWS_REGION?.trim() || env.AWS_DEFAULT_REGION?.trim() || "us-east-1";
  const guardrail = guardrailSettings(env);
  const noPartisan = noPartisanGuardrailVersion(env);
  const maxAttempts = bedrockMaxAttempts(env);
  let client: BedrockRuntimeClient | null = null;

  return async (input) => {
    client ??= new BedrockRuntimeClient({ region, maxAttempts, retryMode: "adaptive" });
    const chosen =
      guardrail && input.skipPartisanTopic && noPartisan
        ? { ...guardrail, guardrailVersion: noPartisan }
        : guardrail;
    const response = await client.send(
      new ConverseCommand(buildConverseInput(input, chosen)),
      input.signal ? { abortSignal: input.signal } : {},
    );
    return {
      stopReason: normalizeStopReason(response.stopReason),
      message: fromSdkMessage(response.output?.message),
      usage: {
        inputTokens: response.usage?.inputTokens ?? 0,
        outputTokens: response.usage?.outputTokens ?? 0,
      },
    };
  };
}

/** The Converse request body. Exported so tests can check it without calling AWS. */
export function buildConverseInput(
  input: Parameters<ConverseFn>[0],
  guardrail: GuardrailSettings | null,
): ConverseCommandInput {
  return {
    modelId: input.modelId,
    system: [{ text: input.system }],
    messages: input.messages.map((message, index) => toSdkMessage(message, guardrail != null && index === 0)),
    ...(input.noTools ? {} : { toolConfig: { tools: bedrockTools } }),
    inferenceConfig: inferenceConfigFor(input.modelId, input.maxTokens),
    ...(isNovaModel(input.modelId)
      ? { additionalModelRequestFields: { inferenceConfig: { topK: 1 } } as DocumentType }
      : {}),
    ...(guardrail ? { guardrailConfig: { ...guardrail } } : {}),
  };
}

export function normalizeStopReason(stopReason: string | undefined): ConverseResponse["stopReason"] {
  if (stopReason === "end_turn" || stopReason === "tool_use" || stopReason === "max_tokens") return stopReason;
  if (stopReason === "guardrail_intervened" || stopReason === "content_filtered") return "guardrail_intervened";
  return "other";
}

/**
 * `maxTokens` never exceeds {@link CHAT_MAX_TOKENS}. Claude 5.5 rejects
 * `temperature` on Converse, so it is omitted for ids that contain `haiku-5`
 * or `sonnet-5`, or match `claude-*-5-5`. Nova and older Claude ids keep
 * temperature 0 (Nova also gets greedy `topK: 1` for reliable tool calls).
 */
export function inferenceConfigFor(
  modelId: string,
  maxTokens: number,
): InferenceConfiguration {
  const capped = Math.max(1, Math.min(CHAT_MAX_TOKENS, Math.floor(maxTokens)));
  if (modelOmitsTemperature(modelId)) return { maxTokens: capped };
  return { maxTokens: capped, temperature: 0 };
}

function modelOmitsTemperature(modelId: string): boolean {
  const id = modelId.toLowerCase();
  return (
    id.includes("haiku-5") ||
    id.includes("sonnet-5") ||
    /claude-[a-z0-9]+-5-5/.test(id)
  );
}

/**
 * With a guardrail, only the visitor's own question (the first user message) is
 * tagged `guardContent`, so Bedrock screens that text on every turn. Tool
 * results are the site's own records. Screening them made the Partisan topic
 * fire on party names in a race roster and block the answer.
 */
function toSdkMessage(message: ChatMessage, guardVisitorText = false): Message {
  const content = message.content
    .filter((block) => !("text" in block) || block.text.trim().length > 0)
    .map((block) =>
      guardVisitorText && message.role === "user" && "text" in block
        ? ({ guardContent: { text: { text: block.text } } } as ContentBlock)
        : toSdkBlock(block),
    );
  return {
    role: message.role,
    content: content.length > 0 ? content : [{ text: "(no text)" }],
  };
}

function toSdkBlock(block: ChatContentBlock): ContentBlock {
  if ("text" in block) return { text: block.text };
  if ("toolUse" in block) {
    return {
      toolUse: {
        toolUseId: block.toolUse.toolUseId,
        name: block.toolUse.name,
        input: asDocument(block.toolUse.input),
      },
    };
  }
  return {
    toolResult: {
      toolUseId: block.toolResult.toolUseId,
      status: block.toolResult.status,
      content: [{ json: block.toolResult.content as DocumentType }],
    },
  };
}

function fromSdkMessage(message: Message | undefined): ChatMessage {
  const content: ChatContentBlock[] = [];
  for (const block of message?.content ?? []) {
    if ("text" in block && typeof block.text === "string") {
      content.push({ text: block.text });
      continue;
    }
    if ("toolUse" in block && block.toolUse?.toolUseId && block.toolUse.name) {
      content.push({
        toolUse: {
          toolUseId: block.toolUse.toolUseId,
          name: block.toolUse.name,
          input: block.toolUse.input ?? {},
        },
      });
    }
  }
  return { role: "assistant", content };
}

function asDocument(value: unknown): DocumentType {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return value as DocumentType;
}

/** Visitor-facing model text. `<thinking>` blocks are removed. */
export function textOf(message: ChatMessage): string {
  return stripThinking(
    message.content
      .flatMap((block) => ("text" in block ? [block.text] : []))
      .join("\n"),
  );
}

export function toolUses(message: ChatMessage): Array<{
  toolUseId: string;
  name: string;
  input: unknown;
}> {
  return message.content.flatMap((block) =>
    "toolUse" in block ? [block.toolUse] : [],
  );
}
