export type ChatSource = {
  title: string;
  url: string;
  as_of: string;
};

export type ChatMode = "factual" | "alignment";

export type ChatAnswer = {
  outcome?: "answered" | "needs_clarification" | "coverage_gap" | "no_match" | "out_of_scope" | "advice_refused";
  suggestions?: string[];
  answer_markdown: string;
  sources: ChatSource[];
  refused: boolean;
  mode?: ChatMode;
  refreshedAt?: string | null;
};

export type ChatRequest = {
  history?: { role: "user" | "assistant"; text: string }[];
  districts?: string[];
  office?: "senate" | "house" | "president" | "governor";
  message: string;
  raceId?: string;
  candidateId?: string;
  cycle?: number;
  year?: number;
  state?: string;
  zip?: string;
  threadId?: string;
};

export type ChatContentBlock =
  | { text: string }
  | { toolUse: { toolUseId: string; name: string; input: unknown } }
  | {
      toolResult: {
        toolUseId: string;
        status: "success" | "error";
        content: Record<string, unknown>;
      };
    };

export type ChatMessage = {
  role: "user" | "assistant";
  content: ChatContentBlock[];
};

export type ConverseResponse = {
  stopReason: "end_turn" | "tool_use" | "max_tokens" | "guardrail_intervened" | "other";
  message: ChatMessage;
  usage?: { inputTokens: number; outputTokens: number };
};

export type ConverseFn = (input: {
  modelId: string;
  system: string;
  messages: ChatMessage[];
  maxTokens: number;
  signal?: AbortSignal;
  noTools?: boolean;
  skipPartisanTopic?: boolean;
}) => Promise<ConverseResponse>;
