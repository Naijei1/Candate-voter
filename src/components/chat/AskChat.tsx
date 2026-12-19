"use client";
import { Button, Input, Chip } from "@/components/ui";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { errorCopy } from "@/lib/chat/ui";
import type { ChatSource } from "@/lib/chat/types";
import { ExtLink } from "../tv/ExtLink";
import { MarkdownAnswer } from "./MarkdownAnswer";
import { askHistoryKey } from "@/lib/chat/routing";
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
              ? <Link href={source.url}>{source.title}</Link>
              : <ExtLink href={source.url}>{source.title}</ExtLink>}
          </li>
        ))}
      </ul>
    </details>
  );
}

type Props = { question: string; prompts: string[]; state?: string; };

export function applyAskQuestion(question: string, turnCount: number, setDraft: (text: string) => void, submit: (text: string) => void) {
  if (!question.trim()) return;
  if (turnCount) setDraft(question);
  else submit(question);
}

export function AskChat({ question, prompts, state }: Props) {
  const chat = useChat();
  const [zip, setZip] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const handled = useRef("");
  const { syncBinding, ready, setDraft, send: submit, pending, turns } = chat;
  useEffect(() => syncBinding(askHistoryKey({ state })), [syncBinding, state]);
  useEffect(() => {
    if (!ready || pending || handled.current === question) return;
    handled.current = question;
    applyAskQuestion(question, turns.length, setDraft, text => void submit(text, { state }));
  }, [ready, pending, question, turns.length, setDraft, submit, state]);
  const context = { state: zip ? undefined : state, zip };

  function send(text: string) {
    if (chat.pending || !text.trim() || !input.current?.form?.reportValidity()) return;
    void chat.send(text, context);
    input.current.focus();
  }

  function chips(items: string[]) {
    return (
      <div className="chips">
        {items.map(text => (
          <Chip key={text} disabled={chat.pending} onClick={() => send(text)}>
            {text}
          </Chip>
        ))}
      </div>
    );
  }

  return (
    <div className="ab [overflow-wrap:anywhere]">
      {chat.turns.length === 0 && chips(prompts)}
      <div aria-live="polite" className="ab-out">
        {chat.turns.map((turn, index) => {
          if (turn.role === "user") return <p key={turn.id} className="ab-q">{turn.text}</p>;
          if (turn.status === "loading") return <p key={turn.id}>Looking up records…</p>;
          if (turn.status === "error") {
            return (
              <div key={turn.id}>
                {errorCopy(turn.kind, turn.retryAfterSeconds)}
                {index === chat.turns.length - 1 && (
                  <Chip onClick={() => void chat.retry(context)}>Retry</Chip>
                )}
              </div>
            );
          }
          if (!turn.markdown) return null;
          return (
            <article className="ab-a" key={turn.id}>
              <MarkdownAnswer markdown={turn.markdown} />
              <Sources sources={turn.sources} />
              {turn.suggestions && chips(turn.suggestions)}
            </article>
          );
        })}
      </div>
      <form className="mt-5" onSubmit={event => { event.preventDefault(); send(chat.draft); }} aria-label="Ask THE VOTE">
        <Input
          label="ZIP code (optional)"
          className="w-28"
          inputMode="numeric"
          autoComplete="postal-code"
          pattern="[0-9]{5}"
          title="Enter five digits"
          maxLength={5}
          value={zip}
          onChange={e => setZip(e.target.value)}
        />
        <div className="ab-f mt-3">
          <Input
            hideLabel
            label="Your question"
            ref={input}
            aria-label="Your question"
            placeholder={chat.turns.length ? "Ask a follow-up…" : "Ask about a race…"}
            maxLength={2000}
            value={chat.draft}
            onChange={e => chat.setDraft(e.target.value)}
          />
          {chat.pending
            ? <Button type="button" variant="primary" onClick={chat.cancel}>Cancel</Button>
            : <Button variant="primary" type="submit">Ask</Button>}
        </div>
      </form>
    </div>
  );
}
