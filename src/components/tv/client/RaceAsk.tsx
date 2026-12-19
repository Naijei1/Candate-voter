"use client";
import { Button, Input, Chip } from "@/components/ui";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { MarkdownAnswer } from "@/components/chat/MarkdownAnswer";
import { ChatCancelled, postChatMessage, type ChatCallResult } from "@/lib/chat/browser";
import { buildChatRequestBody } from "@/lib/chat/ui";
import { ExtLink } from "../ExtLink";
import { Icon } from "@/components/ui/Icon";

type Turn = { question: string; result: ChatCallResult | null; };

export function RaceAsk({ raceId, place, questions, state: postal }: { raceId: string; place: string; questions: string[]; state: string; }) {
  const id = useId().replace(/:/g, "");
  const [draft, setDraft] = useState("");
  const [turn, setTurn] = useState<Turn | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  async function ask(text: string) {
    const built = buildChatRequestBody({ message: text, raceId, state: postal });
    if (!built.ok) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setTurn({ question: text, result: null });
    try {
      const result = await postChatMessage({ body: built.body, signal: controller.signal });
      setTurn({ question: text, result });
    } catch (error) {
      if (!(error instanceof ChatCancelled)) setTurn(null);
    }
  }

  const records = (question: string) => `/ask?q=${encodeURIComponent(question)}`;

  return (
    <div className="ra flex flex-col gap-[14px] p-[20px] rounded-[12px] [background:var(--surface-raised)] [border:1px_solid_var(--border-strong)] [box-shadow:var(--shadow)]">
      <h2 className="flex items-center gap-[10px] [font:700_18px/1.2_var(--serif)] text-(--text)">
        <span className="ra-mark [&_.ic]:[fill:#fff] grid [place-items:center] w-[28px] h-[28px] rounded-[50%] [background:var(--accent)] text-(--on-accent) flex-none" aria-hidden="true">
          <Icon name="star" size="xs" />
        </span>
        Ask about this race
      </h2>
      <div className="ra-out [&_.ab-wait]:justify-start [&_.ab-wait]:mt-[10px]" aria-live="polite" aria-busy={turn?.result === null}>
        {turn ? (
          <>
            <p className="ml-auto w-[fit-content] max-w-[90%] [padding:10px_14px] [border-radius:14px_14px_4px_14px] [background:var(--accent)] text-(--on-accent) font-semibold text-[16px]">{turn.question}</p>
            {turn.result === null ? (
              <p className="ab-wait flex items-center gap-[10px] mt-[24px] text-(--text-muted) [justify-content:flex-start]">
                <span className="spin w-[18px] h-[18px] rounded-[50%] [border:2px_solid_rgb(var(--fg-rgb)_/_25%)] [border-top-color:#fff] [animation:spin_1s_linear_infinite] motion-reduce:[animation-duration:3s]" aria-hidden="true" />
                Looking up public records…
              </p>
            ) : turn.result.ok ? (
              <article className={raAClasses} aria-label="Answer">
                <MarkdownAnswer markdown={turn.result.answer_markdown} />
                {turn.result.sources.length > 0 ? (
                  <p className="ra-src [&_a]:text-(--link) text-[14px] text-(--text-muted) mt-[10px]">
                    Sources:{" "}
                    {turn.result.sources.slice(0, 4).map((source, index) => (
                      <span key={`${source.url}-${index}`}>
                        {index ? " · " : ""}
                        <ExtLink href={source.url}>{source.title || source.url}</ExtLink>
                      </span>
                    ))}
                  </p>
                ) : null}
              </article>
            ) : (
              <p className={raAClasses}>
                The AI tool could not answer right now. <Link href={records(turn.question)}>See the answer from our records</Link>
              </p>
            )}
          </>
        ) : (
          <p className="text-(--text-muted) text-[16px]">Answers come only from {place} records: filings, statements, votes and FEC reports.</p>
        )}
      </div>
      <ul className="ra-chips [&_.chip]:w-full [&_.chip]:rounded-[12px] [&_.chip]:[padding:10px_14px] [&_.chip]:[background:var(--surface)] [&_.chip]:text-[16px] [&_.chip:disabled]:[opacity:.7] [&_.chip:disabled]:[cursor:progress] grid gap-[8px]" role="list" aria-label="Suggested questions">
        {questions.map((question) => (
          <li key={question}>
            <Chip


              disabled={turn?.result === null}
              onClick={() => {
                setDraft(question);
                void ask(question);
              }}
            >
              {question}
            </Chip>
          </li>
        ))}
      </ul>
      <form
        className="composer flex gap-[8px] items-center [background:var(--surface)] [border:1px_solid_var(--line-2)] [padding:4px_4px_4px_16px] [&:focus-within]:[outline:3px_solid_var(--focus)] [&:focus-within]:[outline-offset:2px] [&_input]:[flex:1] [&_input]:min-w-0 [&_input]:min-h-[44px] [&_input]:[border:0] [&_input]:[background:none] [&_input]:text-(--ink) [&_input]:[font:400_18px_var(--sans)] [&_input]:[outline:none] [&_input]:p-0 [&.big]:mt-[32px] [&.big]:pl-[20px] [&.big_input]:min-h-[52px] [&.big_input]:text-[18px] [&_>_.ic]:text-(--ink-2) rounded-[999px] [@media(max-width:420px)]:[&.big]:flex-wrap [@media(max-width:420px)]:[&.big]:rounded-[12px] [@media(max-width:420px)]:[&.big]:p-[12px] [@media(max-width:420px)]:[&.big]:gap-[8px] [@media(max-width:420px)]:[&.big_input]:[flex:1_1_100%] [@media(max-width:420px)]:[&.big_input]:min-h-[48px] [@media(max-width:420px)]:[&.big_.ui-btn]:[flex:1_1_100%] [@media(max-width:420px)]:[&.big_.ui-btn]:justify-center [@media(max-width:420px)]:[&.big_.ui-btn]:min-h-[48px] ra-f pl-[14px]"
        onSubmit={(event) => {
          event.preventDefault();
          if (draft.trim()) void ask(draft.trim());
        }}
      >
        <Input
          hideLabel
          label={`Your question about ${place}`}
          id={`${id}-q`}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="Ask a question…"
          autoComplete="off"
          enterKeyHint="send"
          maxLength={300}
        />
        <Button variant="primary" size="sm" type="submit" disabled={turn?.result === null || !draft.trim()}>
          Ask
        </Button>
      </form>
    </div>
  );
}

const raAClasses = [
  "ra-a mt-[10px] [padding:14px_16px] [border-radius:14px_14px_14px_4px] [background:var(--surface)]",
  "[border:1px_solid_var(--border)] text-[16px] [&_p_+_p]:mt-[8px] [&_ul]:mt-[8px]",
].join(" ");
