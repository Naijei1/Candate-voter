"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { MarkdownAnswer } from "@/components/chat/MarkdownAnswer";
import { ChatCancelled, postChatMessage, type ChatCallResult } from "@/lib/chat/browser";
import { buildChatRequestBody } from "@/lib/chat/ui";
import { ExtLink } from "../ExtLink";
import { Icon } from "../Icon";

type Turn = { question: string; result: ChatCallResult | null };

/** The race page's AI panel. Questions go to /api/chat scoped to this race; answers cite their records. */
export function RaceAsk({ raceId, place, questions, state: postal }: { raceId: string; place: string; questions: string[]; state: string }) {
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
    <div className="ra">
      <h2 className="ra-t">
        <span className="ra-mark" aria-hidden="true">
          <Icon name="star" size="xs" />
        </span>
        Ask about this race
      </h2>
      <div className="ra-out" aria-live="polite" aria-busy={turn?.result === null}>
        {turn ? (
          <>
            <p className="ra-q">{turn.question}</p>
            {turn.result === null ? (
              <p className="ab-wait">
                <span className="spin" aria-hidden="true" />
                Looking up public records…
              </p>
            ) : turn.result.ok ? (
              <article className="ra-a" aria-label="Answer">
                <MarkdownAnswer markdown={turn.result.answer_markdown} />
                {turn.result.sources.length > 0 ? (
                  <p className="ra-src">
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
              <p className="ra-a">
                The AI tool could not answer right now. <Link href={records(turn.question)}>See the answer from our records</Link>
              </p>
            )}
          </>
        ) : (
          <p className="ra-hint">Answers come only from {place} records: filings, statements, votes and FEC reports.</p>
        )}
      </div>
      <ul className="ra-chips" role="list" aria-label="Suggested questions">
        {questions.map((question) => (
          <li key={question}>
            <button
              className="chip"
              type="button"
              disabled={turn?.result === null}
              onClick={() => {
                setDraft(question);
                void ask(question);
              }}
            >
              {question}
            </button>
          </li>
        ))}
      </ul>
      <form
        className="composer ra-f"
        onSubmit={(event) => {
          event.preventDefault();
          if (draft.trim()) void ask(draft.trim());
        }}
      >
        <label className="sr" htmlFor={`${id}-q`}>
          Your question about {place}
        </label>
        <input className="input" id={`${id}-q`} value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Ask a question…" autoComplete="off" enterKeyHint="send" maxLength={300} />
        <button className="btn red sm" type="submit" disabled={turn?.result === null || !draft.trim()}>
          Ask
        </button>
      </form>
    </div>
  );
}
