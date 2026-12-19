"use client";
import { Button, Input, Chip, TextLink } from "@/components/ui";

import { resolveEntities } from "@/lib/chat/scope";
import React, { useEffect, useRef, useState } from "react";
import { errorCopy } from "@/lib/chat/browser";
import type { ChatSource } from "@/lib/chat/types";
import { ExtLink } from "../tv/ExtLink";
import { MarkdownAnswer } from "./MarkdownAnswer";
import { askHistoryKey } from "@/lib/chat/scope";
import { useChat } from "./useChat";

function Sources({ sources }: { sources: ChatSource[]; }) {
  if (!sources.length) return null;
  return (
    <details>
      <summary className="min-h-11 cursor-pointer py-3">Sources</summary>
      <ul>
        {sources.map(source => (
          <li key={source.url}>
            {source.url.startsWith("/")
              ? <TextLink href={source.url}>{source.title}</TextLink>
              : <ExtLink href={source.url}>{source.title}</ExtLink>}
          </li>
        ))}
      </ul>
    </details>
  );
}

type Props = { question?: string; compact?: boolean; raceId?: string; cycle?: number; place?: string; prompts: string[]; state?: string; };

export function applyAskQuestion(question: string, turnCount: number, setDraft: (text: string) => void, submit: (text: string) => void) {
  if (!question.trim()) return;
  if (turnCount) setDraft(question);
  else submit(question);
}

export function AskChat({ question = "", prompts, state, raceId, cycle, compact, place }: Props) {
  const chat = useChat(!compact && !raceId);
  const [zip, setZip] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const handled = useRef("");
  const { syncBinding, ready, setDraft, send: submit, pending, turns } = chat;
  useEffect(() => syncBinding(askHistoryKey({ state, raceId, cycle })), [syncBinding, state, raceId, cycle]);
  useEffect(() => {
    if (!ready || pending || handled.current === question) return;
    handled.current = question;
    applyAskQuestion(question, turns.length, setDraft, text => void submit(text, { state, raceId, cycle }));
  }, [ready, pending, question, turns.length, setDraft, submit, state, raceId, cycle]);

  function context(text: string) {
    const parsed = compact ? resolveEntities(text) : undefined;
    return { raceId, cycle: parsed?.cycle ?? cycle, state: zip || parsed?.zip ? undefined : parsed?.state ?? state, zip };
  }

  function send(text: string) {
    if (chat.pending || !text.trim() || !input.current?.form?.reportValidity()) return;
    void chat.send(text, context(text));
    input.current.focus();
  }

  const last = turns.at(-1);
  const retryAt = last && "retryAt" in last ? last.retryAt ?? 0 : 0;
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (retryAt <= now) return;
    const timer = setTimeout(() => setNow(Date.now()), Math.max(0, retryAt - Date.now()));
    return () => clearTimeout(timer);
  }, [retryAt, now]);
  const previous = turns.at(-2);
  const lastQuestion = previous?.role === "user" ? previous.text : "";

  function chips(items: string[]) {
    return (
      <div className="mt-4 flex flex-wrap gap-3">
        {items.map(text => (
          <Chip key={text} disabled={chat.pending} onClick={() => send(text)}>
            {text}
          </Chip>
        ))}
      </div>
    );
  }

  return (
    <div className="grid min-w-0 max-w-[860px] rounded-card border border-solid border-[var(--border)] bg-[var(--surface-raised)] p-4 [overflow-wrap:anywhere]">
      {raceId && <h2 className="text-lg">Ask about this race</h2>}
      <div aria-live="polite" className="my-3 grid min-w-0 gap-3 empty:hidden">
        {chat.turns.map((turn, index) => {
          if (turn.role === "user") return <p key={turn.id} className="ab-q [font:700_18px/1.2_var(--serif)] mb-[10px]">{turn.text}</p>;
          if (turn.status === "loading") return <p key={turn.id}>Looking up records…</p>;
          if (turn.status === "error") {
            return (
              <div key={turn.id}>
                {errorCopy(turn.kind, turn.retryAfterSeconds)}
                {turn.kind !== "bad_request" && index === chat.turns.length - 1 && (
                  <Chip disabled={retryAt > now} onClick={() => void chat.retry(context(lastQuestion))}>Retry</Chip>
                )}
              </div>
            );
          }
          if (!turn.markdown) return null;
          return (
            <article className="ab-a mt-[24px] [padding:22px_24px] rounded-card [background:var(--surface)] [border:1px_solid_var(--border)] text-left" key={turn.id}>
              <MarkdownAnswer markdown={turn.markdown} />
              <Sources sources={turn.sources} />
              {turn.suggestions && chips(turn.suggestions)}
            </article>
          );
        })}
      </div>
      <form className="flex min-w-0 flex-wrap gap-3 sm:flex-nowrap" onSubmit={event => { event.preventDefault(); send(chat.draft); }} aria-label="Ask THE VOTE">
        {!compact && !raceId && (
          <div className="w-[120px] shrink-0">
            <Input
              hideLabel
              label="ZIP code (optional)"
              placeholder="ZIP (opt.)"
              inputMode="numeric"
              autoComplete="postal-code"
              pattern="[0-9]{5}"
              title="Enter five digits"
              maxLength={5}
              value={zip}
              onChange={e => setZip(e.target.value)}
            />
          </div>
        )}
        <div className="order-first min-w-0 basis-full sm:order-none sm:flex-1">
          <Input
            hideLabel
            label={place ? `Your question about ${place}` : "Your question"}
            ref={input}
            placeholder={turns.length ? "Ask a follow-up…" : "Ask about a race..."}
            maxLength={compact || raceId ? 300 : 2000}
            value={chat.draft}
            onChange={e => setDraft(e.target.value)}
          />
        </div>
        {pending
          ? <Button className="flex-1 sm:flex-none" variant="primary" onClick={chat.cancel}>Cancel</Button>
          : <Button className="flex-1 sm:flex-none" variant="primary" type="submit">Ask</Button>}
      </form>
      {!turns.length && chips(prompts)}
    </div>
  );
}
