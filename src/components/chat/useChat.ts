"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { resolveEntities, applyPagePrefix, askHistoryScope, narrowAskContext,
  scopeFromHistoryKey, shouldDropHistoryForSend, type AskHistoryScope } from "@/lib/chat/scope";
import { ChatCancelled, postChatMessage, buildChatRequestBody,
  type ChatCallResult, type ChatContextInput, type ChatErrorKind } from "@/lib/chat/browser";
import type { ChatMode, ChatSource } from "@/lib/chat/types";

const SESSION_KEY = "candate.chat.session";

export type UserTurn = { id: string; role: "user"; text: string };

type AssistantTurn = { id: string; role: "assistant" } & (
  | { status: "loading" }
  | { status: "done" | "refused"; markdown: string; suggestions?: string[]; sources: ChatSource[]; mode: ChatMode | null }
  | { status: "error"; kind: ChatErrorKind; retryAt: number | null; retryAfterSeconds: number | null; hadRetryAfter: boolean }
);
export type ChatTurn = UserTurn | AssistantTurn;
type History = {
  turns: ChatTurn[]; draft: string; threadId?: string;
  bindingKey: string | null; historyScope: AskHistoryScope | null;
};
const empty: History = { turns: [], draft: "", bindingKey: null, historyScope: null };

export function applyAskBinding(state: History, key: string, stored: History | null) {
  if (state.bindingKey === key) return { state, restore: false, clear: false };
  const clear = state.bindingKey != null;
  const historyScope = scopeFromHistoryKey(key);
  if (stored?.bindingKey === key && (!clear || (!state.turns.length && state.threadId == null))) {
    return { state: { ...stored, historyScope: stored.historyScope ?? historyScope }, restore: true, clear: false };
  }
  return { state: { ...empty, bindingKey: key, historyScope, draft: clear ? "" : state.draft }, restore: false, clear };
}

export function settleAssistantTurn(turns: ChatTurn[], id: string, result: ChatCallResult, now: number): ChatTurn[] {
  const target = turns.find(t => t.role === "assistant" && t.id === id)
    ?? turns.findLast(t => t.role === "assistant" && t.status === "loading");
  return turns.map((turn): ChatTurn => {
    if (turn !== target || turn.role !== "assistant") return turn;
    const base = { id: turn.id, role: turn.role };
    if (result.ok) return {
      ...base, status: result.refused ? "refused" : "done", markdown: result.answer_markdown,
      suggestions: result.suggestions, sources: result.sources, mode: result.mode,
    };
    const wait = result.kind === "rate_limit" ? result.retryAfterSeconds : null;
    return { ...base, status: "error", kind: result.kind, retryAfterSeconds: wait,
      retryAt: wait && wait > 0 ? now + wait * 1000 : null, hadRetryAfter: wait != null };
  });
}

export function postTurn(built: Extract<ReturnType<typeof buildChatRequestBody>, { ok: true }>, before: Pick<History, "turns">, drop: boolean, signal: AbortSignal, fetchImpl?: typeof fetch) {
  built.body.history = drop ? [] : historyPairs(before.turns);
  return postChatMessage({ body: built.body, signal, fetchImpl });
}

function historyPairs(turns: ChatTurn[]) {
  return turns.flatMap((turn, index) => {
    const user = turns[index - 1];
    if (user?.role !== "user" || !("markdown" in turn)) return [];
    const text = turn.markdown.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").trim();
    return text ? [{ role: user.role, text: user.text.slice(0, 600) }, { role: turn.role, text: text.slice(0, 600) }] : [];
  }).slice(-6);
}

export function useChat(persist = true) {
  const [state, render] = useState(empty);
  const current = useRef(state);
  const active = useRef<AbortController | null>(null);
  const resolved = useRef<ChatContextInput>({});
  const update = useCallback((patch: Partial<History>) => {
    current.current = { ...current.current, ...patch };
    render(current.current);
  }, []);
  const setDraft = useCallback((draft: string) => update({ draft }), [update]);
  const syncBinding = useCallback((key: string) => {
    if (current.current.bindingKey === key) return;
    const next = applyAskBinding(current.current, key, persist ? readSession() : null);
    active.current?.abort();
    active.current = null;
    resolved.current = {};
    update({ threadId: undefined, ...next.state });
  }, [persist, update]);

  useEffect(() => {
    if (!persist || !state.bindingKey) return;
    if (!state.turns.length && state.threadId == null) {
      const old = readSession();
      if (old?.turns.length && old.bindingKey !== state.bindingKey) return;
    }
    const turns = state.turns.filter(t => t.role === "user" || t.status !== "loading");
    try { sessionStorage.setItem(SESSION_KEY, JSON.stringify({ ...state, turns, version: 2 })); } catch {}
  }, [persist, state]);

  const cancel = useCallback(() => {
    if (!active.current) return;
    active.current.abort();
    active.current = null;
    const { turns } = current.current;
    const user = turns.at(-2);
    if (user?.role === "user") update({ draft: user.text, turns: turns.slice(0, -2) });
  }, [update]);

  const send = useCallback(async (input: string, context: ChatContextInput, retry = false) => {
    const message = input.trim();
    const before = current.current;
    const last = before.turns.at(-1);
    if (!message || active.current || (last && "retryAt" in last && (last.retryAt ?? 0) > Date.now())) return;
    const drop = !retry && shouldDropHistoryForSend(before.historyScope, message, context);
    const turns = retry ? before.turns.slice(0, -1) : drop ? [] : [...before.turns];
    if (!retry) turns.push({ role: "user", text: message, id: newId() });
    const id = retry && last ? last.id : newId();
    turns.push({ role: "assistant", status: "loading", id });
    const controller = new AbortController();
    active.current = controller;
    let historyScope = before.historyScope;
    if (drop) historyScope = "senate";
    else if (!retry) historyScope = askHistoryScope(narrowAskContext(message, context)) === "senate"
      ? historyScope ?? "senate" : askHistoryScope(context);
    update({ turns, historyScope, threadId: drop ? undefined : before.threadId, draft: retry ? before.draft : "" });
    let result: ChatCallResult;
    try {
      const entities = resolveEntities(message);
      const followUp = /\b(?:them|they|their|those|that race|this race|he|she|his|her)\b/i.test(message);
      const inherit = followUp && !entities.state && !entities.zip && !entities.office && !entities.cycle &&
        !context.raceId && (!context.zip || context.zip === resolved.current.zip);
      const scoped = narrowAskContext(message, inherit ? { ...context, ...resolved.current } : context);
      const built = buildChatRequestBody({
        ...scoped,
        message: applyPagePrefix(scoped.messagePrefix, message),
        threadId: current.current.threadId,
      });
      if (built.ok) {
        result = await postTurn(built, before, drop, controller.signal);
      } else result = { ok: false, kind: "bad_request", retryAfterSeconds: null };
    } catch (error) {
      if (active.current !== controller) return;
      if (error instanceof ChatCancelled) return cancel();
      result = { ok: false, kind: "network", retryAfterSeconds: null };
    }
    if (active.current !== controller) return;
    active.current = null;
    if (result.ok && result.context) resolved.current = result.context;
    update({ turns: settleAssistantTurn(turns, id, result, Date.now()),
      ...(result.ok && result.threadId ? { threadId: result.threadId } : {}),
      ...(!result.ok && result.kind === "bad_request" ? { draft: message } : {}) });
  }, [cancel, update]);

  function retry(context: ChatContextInput) {
    const last = state.turns.at(-1);
    const user = state.turns.at(-2);
    if (last && "kind" in last && last.kind !== "bad_request" && user?.role === "user") return send(user.text, context, true);
  }
  const last = state.turns.at(-1);
  return { ...state, ready: !!state.bindingKey, pending: last?.role === "assistant" && last.status === "loading",
    send, retry, cancel, setDraft, syncBinding };
}

function readSession(): History | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as History & { version: number };
    if (!parsed || parsed.version !== 2 || typeof parsed.bindingKey !== "string" || !Array.isArray(parsed.turns)) {
      return null;
    }
    return {
      bindingKey: parsed.bindingKey,
      historyScope: readHistoryScope(parsed.historyScope, parsed.bindingKey),
      threadId: typeof parsed.threadId === "string" ? parsed.threadId : undefined,
      draft: typeof parsed.draft === "string" ? parsed.draft.slice(0, 2000) : "",
      turns: parsed.turns.filter(isTurn),
    };
  } catch {
    return null;
  }
}

function readHistoryScope(value: unknown, key: string): AskHistoryScope {
  return value === "senate" || value === "house" || value === "president" || value === "mixed" || value === "open"
    ? value : scopeFromHistoryKey(key);
}

function isTurn(turn: ChatTurn): boolean {
  if (!turn || typeof turn.id !== "string") return false;
  if (turn.role === "user") return typeof turn.text === "string";
  if (turn.role !== "assistant") return false;
  if (turn.status === "error") return typeof turn.kind === "string";
  return (turn.status === "done" || turn.status === "refused") && typeof turn.markdown === "string"
    && Array.isArray(turn.sources) && (turn.mode == null || turn.mode === "factual" || turn.mode === "alignment");
}

function newId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `turn-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}
