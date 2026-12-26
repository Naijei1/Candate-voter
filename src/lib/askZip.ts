import { visitorQuestion, type ChatRequest } from "./chat-client";
import { normalizeZip } from "./client-core";

export const ASK_ZIP_COPY = {
  ask: "What's your 5-digit ZIP code? Send it here, or tap **Use my location** below.",
  bad: "That doesn't look like a 5-digit ZIP code. Check it and send it again.",
} as const;

const PLACE_NOUN = String.raw`(?:reps?|representatives?|congress(?:man|woman|person|members?)|senators?|governors?|ballots?|districts?|races?|candidates?|states?)`;
const ZIP_ONLY = /^(?:(?:my zip(?: code)? is|it['’]s)\s+)?(\d{5}(?:-\d{4})?)\s*[.!?]?$/i;

function askedText(text: string): string {
  return visitorQuestion(text).trim();
}

export function needsPlace(text: string): boolean {
  const question = askedText(text);
  if (/\brepresents?\s+(?:me|us)\b/i.test(question)) return true;
  return /\b(?:my|our)\b/i.test(question) && new RegExp(String.raw`\b${PLACE_NOUN}\b`, "i").test(question);
}

export function placeOffice(text: string): "house" | "senate" | "governor" | undefined {
  const question = askedText(text);
  if (/\bstate\s+(?:reps?|representatives?|senators?)\b/i.test(question)) return undefined;
  if (/\bgovernors?\b/i.test(question)) return "governor";
  if (/\bsenators?\b/i.test(question)) return "senate";
  if (/\b(?:reps?|representatives?|congress(?:man|woman|person)|house)\b/i.test(question) || /\brepresents?\s+(?:me|us)\b/i.test(question)) return "house";
  return undefined;
}

export function zipOnly(text: string): boolean {
  return ZIP_ONLY.test(askedText(text));
}

export function zipFromAsk(text: string): string | undefined {
  const match = ZIP_ONLY.exec(askedText(text));
  return match?.[1] ? normalizeZip(match[1]) ?? undefined : undefined;
}

export function badZipOnly(text: string): boolean {
  const question = askedText(text);
  return /^\d+$/.test(question) && !/^\d{5}$/.test(question);
}

export function pendingQuestion(history: ChatRequest["history"]): string | null {
  const turns = history ?? [];
  for (let index = turns.length - 1; index >= 0; index -= 1) {
    const turn = turns[index];
    if (turn?.role !== "user") continue;
    const text = askedText(turn.text);
    if (zipOnly(text) || badZipOnly(text)) continue;
    return needsPlace(text) ? text : null;
  }
  return null;
}

export function restoreQuestion(request: ChatRequest): ChatRequest {
  const question = askedText(request.message);
  if (!zipOnly(question)) return request;
  const pending = pendingQuestion(request.history);
  const zip = zipFromAsk(question);
  if (!pending || !zip) return request;
  const split = request.message.startsWith("Page context:") ? request.message.indexOf("\n\n") : -1;
  const prefix = split >= 0 ? request.message.slice(0, split + 2) : "";
  return { ...request, message: `${prefix}${pending} ${zip}` };
}
