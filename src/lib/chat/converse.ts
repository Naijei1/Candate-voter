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
import { bedrockMaxAttempts, CHAT_MAX_TOKENS, guardrailSettings, isAnthropicModel, isNovaModel, noPartisanGuardrailVersion, type GuardrailSettings } from "./config";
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

export function buildConverseInput(
  input: Parameters<ConverseFn>[0],
  guardrail: GuardrailSettings | null,
): ConverseCommandInput {
  const cache = isAnthropicModel(input.modelId) ? [{ cachePoint: { type: "default" as const } }] : [];
  let lastUserIndex = -1;
  input.messages.forEach((message, index) => {
    if (message.role === "user" && message.content.some(block => "text" in block)) lastUserIndex = index;
  });
  return {
    modelId: input.modelId,
    system: [{ text: input.system }, ...cache],
    messages: input.messages.map((message, index) => toSdkMessage(message, guardrail != null && index === lastUserIndex)),
    ...(input.noTools ? {} : { toolConfig: { tools: [...bedrockTools, ...cache] } }),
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
