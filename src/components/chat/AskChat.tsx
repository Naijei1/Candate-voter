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
      <div className="chips flex flex-wrap gap-[8px] [&.col]:flex-col [&.col]:items-stretch [@media(max-width:600px)]:[&_.chip]:pt-[8px] [@media(max-width:600px)]:[&_.chip]:pb-[8px] [&.col_.chip]:rounded-[12px] [&.col_.chip]:[padding:10px_14px] [&.col_.chip]:min-h-[44px] [&[role='group']]:flex [&[role='group']]:flex-wrap [&[role='group']]:[gap:0_24px] [&[role='group']]:[border-bottom:1px_solid_var(--border)] [&[role='group']]:mb-[16px] [&_>_a.chip]:min-h-[44px] [&_>_a.chip]:p-0 [&_>_a.chip]:[border:0] [&_>_a.chip]:rounded-none [&_>_a.chip]:[background:none] [&_>_a.chip]:text-(--link) [&_>_a.chip]:font-normal [&_>_a.chip]:underline [&_>_a.chip]:[text-underline-offset:3px] [&_>_a.chip:hover]:text-(--text) [&_>_a.chip:hover]:[background:none]">
        {items.map(text => (
          <Chip key={text} disabled={chat.pending} onClick={() => send(text)}>
            {text}
          </Chip>
        ))}
      </div>
    );
  }

  return (
    <div className="ab [margin:0_auto] max-w-[860px] [margin-inline:0] [overflow-wrap:anywhere]">
      {chat.turns.length === 0 && chips(prompts)}
      <div aria-live="polite" className="ab-out [&:empty]:hidden">
        {chat.turns.map((turn, index) => {
          if (turn.role === "user") return <p key={turn.id} className="ab-q [font:700_18px/1.2_var(--serif)] mb-[10px]">{turn.text}</p>;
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
            <article className="ab-a mt-[24px] [padding:22px_24px] rounded-[12px] [background:var(--surface)] [border:1px_solid_var(--border)] text-left" key={turn.id}>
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
        <div className="ab-f flex items-center gap-[8px] [padding:8px_8px_8px_22px] rounded-[999px] [border:1px_solid_rgb(var(--fg-rgb)_/_25%)] [&:focus-within]:[border-color:#fff] [&_input]:[flex:1] [&_input]:min-w-0 [&_input]:min-h-[52px] [&_input]:[border:0] [&_input]:[background:none] [&_input]:text-(--text) [&_input]:[font:400_18px/1.3_var(--sans)] [&_input:focus-visible]:[outline:none] [@media(max-width:760px)]:rounded-[12px] [@media(max-width:760px)]:[padding:6px_6px_6px_14px] [@media(max-width:760px)]:[&_input]:text-[16px] [@media(max-width:420px)]:flex-wrap [@media(max-width:420px)]:rounded-[12px] [@media(max-width:420px)]:p-[12px] [@media(max-width:420px)]:gap-[8px] [@media(max-width:420px)]:[&_input]:[flex:1_1_100%] [@media(max-width:420px)]:[&_input]:min-h-[48px] [@media(max-width:420px)]:[&_.ui-btn]:[flex:1_1_100%] [@media(max-width:420px)]:[&_.ui-btn]:justify-center [@media(max-width:420px)]:[&_.ui-btn]:min-h-[48px] [box-shadow:none] [background:var(--surface-raised)] mt-3">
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
