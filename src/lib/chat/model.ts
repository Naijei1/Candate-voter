import { boundedInt } from "./rate-limit";
import { BedrockRuntimeClient, ConverseCommand, type ContentBlock, type ConverseCommandInput, type InferenceConfiguration, type Message, type Tool } from "@aws-sdk/client-bedrock-runtime";
import { type DocumentType } from "@smithy/types";
import { CHAT_TOOL_SPECS } from "./tools";
import { type ChatContentBlock, type ChatMessage, type ConverseFn, type ConverseResponse } from "./types";
export const DEFAULT_HAIKU_MODEL_ID = "us.anthropic.claude-haiku-4-5-20251001-v1:0";
export const DEFAULT_SONNET_MODEL_ID = "us.anthropic.claude-sonnet-5-5";
export const CHAT_MAX_TOKENS = 2048;
export const CHAT_PROMPT_VERSION = "2026-12-18.1";
const DEFAULT_CHAT_BUDGET_MS = 20_000;
export const ASK_CLIENT_ABORT_MS = 25_000;
const COLD_RESPONSE_SLACK_MS = 2_000;
const COLD_BUDGET_FLOOR_MS = 800;

export function coldAskBudgetMs(input: { configured: number; bootedAt: number; now: number; firstRequest: boolean; }): number {
  if (!input.firstRequest) return input.configured; const elapsed = Math.max(0, input.now - input.bootedAt);
  if (elapsed >= ASK_CLIENT_ABORT_MS) return input.configured; const room = ASK_CLIENT_ABORT_MS - elapsed - COLD_RESPONSE_SLACK_MS;
  if (room >= input.configured) return input.configured; return Math.max(COLD_BUDGET_FLOOR_MS, Math.min(input.configured, room)); }
type Env = Record<string,string | undefined>;
const enabled = (value?:string) => /^(1|true|yes)$/i.test(value?.trim() ?? "");
export const chatEnabled = (env:Env) => enabled(env.CANDATE_CHAT_ENABLED);
export const alignmentEnabled = (env:Env) => enabled(env.CANDATE_CHAT_ALIGNMENT?.trim() || "true");

export function chatModelId(env: Env): string { const choice = env.CANDATE_CHAT_MODEL?.trim().toLowerCase().replace(/[\s_]+/g, "-");
  if (choice === "sonnet") return env.BEDROCK_SONNET_MODEL_ID?.trim() || DEFAULT_SONNET_MODEL_ID;
  if (choice === "haiku") return env.BEDROCK_HAIKU_MODEL_ID?.trim() || DEFAULT_HAIKU_MODEL_ID; return env.BEDROCK_MODEL_ID?.trim() || DEFAULT_HAIKU_MODEL_ID; }
export type GuardrailSettings = { guardrailIdentifier: string; guardrailVersion: string; trace: "disabled"; };

export function guardrailSettings(env: Env): GuardrailSettings | null { const id = env.BEDROCK_GUARDRAIL_ID?.trim() ?? "";
  const version = env.BEDROCK_GUARDRAIL_VERSION?.trim() ?? ""; if (!id || !version) return null;
  const validId = /^[a-z0-9]{1,64}$/i.test(id) || /^arn:aws(?:-[a-z]+)*:bedrock:[a-z0-9-]+:\d{12}:guardrail\/[a-z0-9]+$/i.test(id);
  if (!validId || !/^(?:[1-9]\d{0,7}|DRAFT)$/.test(version)) return null; return { guardrailIdentifier: id, guardrailVersion: version, trace: "disabled" }; }

export function noPartisanGuardrailVersion(env: Env): string | null { const version = env.BEDROCK_GUARDRAIL_NO_PARTISAN_VERSION?.trim() ?? "";
  return /^[1-9]\d{0,7}$/.test(version) ? version : null; }

export function bedrockMaxAttempts(env: Env): number { return boundedInt(env.BEDROCK_MAX_ATTEMPTS, 2, 1, 3); }

export function chatBudgetMs(env: Env): number { return boundedInt(env.CANDATE_CHAT_BUDGET_MS, DEFAULT_CHAT_BUDGET_MS, 3_000, 25_000); }

export function isAnthropicModel(modelId: string) { return /anthropic\.claude-/i.test(modelId); }

export function stripThinking(text: string): string { return text .replace(/<thinking\b[^>]*>[\s\S]*?<\/thinking\s*>/gi, "") .replace(/<thinking\b[^>]*>[\s\S]*$/i, "")
    .replace(/<\/thinking\s*>/gi, "") .replace(/<\/?response\s*>/gi, "") .replace(/\n{3,}/g, "\n\n") .trim(); }
const bedrockTools = CHAT_TOOL_SPECS.map((tool) => ({ toolSpec: { name: tool.name, description: tool.description, inputSchema: { json: tool.inputSchema } }, })) as Tool[];

export function createBedrockConverse( env: Env = process.env, ): ConverseFn { const region = env.AWS_REGION?.trim() || env.AWS_DEFAULT_REGION?.trim() || "us-east-1";
  const guardrail = guardrailSettings(env); const noPartisan = noPartisanGuardrailVersion(env); const maxAttempts = bedrockMaxAttempts(env);
  let client: BedrockRuntimeClient | null = null; return async (input) => { client ??= new BedrockRuntimeClient({ region, maxAttempts, retryMode: "adaptive" });
    const chosen = guardrail && input.skipPartisanTopic && noPartisan ? { ...guardrail, guardrailVersion: noPartisan } : guardrail;
    const response = await client.send( new ConverseCommand(buildConverseInput(input, chosen)), input.signal ? { abortSignal: input.signal } : {}, );
    return { stopReason: normalizeStopReason(response.stopReason), message: fromSdkMessage(response.output?.message),
      usage: { inputTokens: response.usage?.inputTokens ?? 0, outputTokens: response.usage?.outputTokens ?? 0 }, }; }; }

export function buildConverseInput( input: Parameters<ConverseFn>[0], guardrail: GuardrailSettings | null, ): ConverseCommandInput {
  const cache = isAnthropicModel(input.modelId) ? [{ cachePoint: { type: "default" as const } }] : [];
  return { modelId: input.modelId, system: [{ text: input.system }, ...cache], messages: input.messages.map(message => toSdkMessage(message, guardrail != null)),
    ...(input.noTools ? {} : { toolConfig: { tools: [...bedrockTools, ...cache] } }), inferenceConfig: inferenceConfigFor(input.modelId, input.maxTokens), ...(guardrail ? { guardrailConfig: { ...guardrail } } : {}), }; }

export function normalizeStopReason(stopReason: string | undefined): ConverseResponse["stopReason"] {
  if (stopReason === "end_turn" || stopReason === "tool_use" || stopReason === "max_tokens") return stopReason;
  if (stopReason === "guardrail_intervened" || stopReason === "content_filtered") return "guardrail_intervened"; return "other"; }

export function inferenceConfigFor( modelId: string, maxTokens: number, ): InferenceConfiguration { const capped = Math.max(1, Math.min(CHAT_MAX_TOKENS, Math.floor(maxTokens)));
  if (modelOmitsTemperature(modelId)) return { maxTokens: capped }; return { maxTokens: capped, temperature: 0 }; }

function modelOmitsTemperature(modelId: string): boolean { const id = modelId.toLowerCase(); return (id.includes("haiku-5") || id.includes("sonnet-5") || /claude-[a-z0-9]+-5-5/.test(id)); }

function toSdkMessage(message: ChatMessage, guardVisitorText = false): Message { const content = message.content .filter((block) => !("text" in block) || block.text.trim().length > 0)
    .map((block) => guardVisitorText && "text" in block ? ({ guardContent: { text: { text: block.text } } } as ContentBlock) : toSdkBlock(block), );
  return { role: message.role, content: content.length > 0 ? content : [{ text: "(no text)" }] }; }

function toSdkBlock(block: ChatContentBlock): ContentBlock { if ("text" in block) return { text: block.text };
  if ("toolUse" in block) { return { toolUse: { ...block.toolUse, input: asDocument(block.toolUse.input) } }; }
  return { toolResult: { toolUseId: block.toolResult.toolUseId, status: block.toolResult.status, content: [{ json: block.toolResult.content as DocumentType }], }, }; }

function fromSdkMessage(message: Message | undefined): ChatMessage { const content: ChatContentBlock[] = [];
  for (const block of message?.content ?? []) { if ("text" in block && typeof block.text === "string") { content.push({ text: block.text }); continue; }
    if ("toolUse" in block && block.toolUse?.toolUseId && block.toolUse.name) {
      content.push({ toolUse: { toolUseId: block.toolUse.toolUseId, name: block.toolUse.name, input: block.toolUse.input ?? {} } }); } }
  return { role: "assistant", content }; }

function asDocument(value: unknown): DocumentType { if (!value || typeof value !== "object" || Array.isArray(value)) return {}; return value as DocumentType; }

export function textOf(message: ChatMessage): string { return stripThinking(message.content .flatMap((block) => ("text" in block ? [block.text] : [])) .join("\n")); }

export function toolUses(message: ChatMessage): Array<{ toolUseId: string; name: string; input: unknown; }> {
  return message.content.flatMap((block) => "toolUse" in block ? [block.toolUse] : []); }
