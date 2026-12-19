"use client";
import { Button, Input, Chip } from "@/components/ui";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { MarkdownAnswer } from "@/components/chat/MarkdownAnswer";
import { ChatCancelled, postChatMessage, type ChatCallResult } from "@/lib/chat/browser";
import { resolveEntities } from "@/lib/chat/routing";
import { buildChatRequestBody } from "@/lib/chat/ui";
import { ExtLink } from "../../ExtLink";
import { Icon } from "@/components/ui/Icon";

type State = { status: "idle"; } | { status: "loading"; question: string; } | { status: "done"; question: string; result: ChatCallResult; };

const ROTATE_MS = 2800;

export function AskBox({ prompts, cycle, state: postal }: { prompts: string[]; cycle: number; state: string; }) {
  const [draft, setDraft] = useState("");
  const [state, setState] = useState<State>({ status: "idle" });
  const [lit, setLit] = useState(0);
  const [rotating, setRotating] = useState(false);
  const [hold, setHold] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) setRotating(true);
  }, []);

  useEffect(() => {
    if (!rotating || hold) return;
    const node = boxRef.current;
    let onScreen = true;
    const observer = node && "IntersectionObserver" in window ? new IntersectionObserver(([entry]) => (onScreen = Boolean(entry?.isIntersecting))) : null;
    if (node) observer?.observe(node);
    const timer = window.setInterval(() => {
      if (onScreen && !document.hidden) setLit((n) => (n + 1) % prompts.length);
    }, ROTATE_MS);
    return () => {
      window.clearInterval(timer);
      observer?.disconnect();
    };
  }, [rotating, hold, prompts.length]);

  useEffect(() => () => abortRef.current?.abort(), []);

  async function ask(text: string) {
    const parsed = resolveEntities(text);
    const built = buildChatRequestBody({ message: text, cycle: parsed.cycle ?? cycle, state: parsed.zip ? undefined : parsed.state ?? postal });
    if (!built.ok) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setState({ status: "loading", question: text });
    try {
      const result = await postChatMessage({ body: built.body, signal: controller.signal });
      setState({ status: "done", question: text, result });
    } catch (error) {
      if (!(error instanceof ChatCancelled)) setState({ status: "idle" });
    }
  }


  return (
    <div className="ab" ref={boxRef}>
      <form
        className="ab-f"
        role="search"
        aria-label="Ask THE VOTE"
        onSubmit={(event) => {
          event.preventDefault();
          if (draft.trim()) void ask(draft.trim());
          else inputRef.current?.focus();
        }}
      >
        <Input
          hideLabel
          label="Ask about a candidate or a race"
          id="ab-q"
          ref={inputRef}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="Ask about a candidate or a race…"
          autoComplete="off"
          enterKeyHint="send"
          maxLength={300}
        />
        <Button variant="primary" type="submit" disabled={state.status === "loading"}>
          Ask
          <Icon name="arrow" size="sm" />
        </Button>
      </form>

      <div className="ab-chips" onMouseEnter={() => setHold(true)} onMouseLeave={() => setHold(false)} onFocus={() => setHold(true)} onBlur={() => setHold(false)}>
        <ul role="list" aria-label="Sample questions">
          {prompts.map((prompt, index) => (
            <li key={prompt}>
              <Chip
                className={`ab-c${rotating && index === lit ? " lit" : ""}`}
                onClick={() => {
                  setDraft(prompt);
                  void ask(prompt);
                }}
              >
                {prompt}
              </Chip>
            </li>
          ))}
        </ul>
        <Button variant="ghost" size="sm" className="ab-rot" type="button" onClick={() => setRotating(!rotating)}>
          <Icon name={rotating ? "pause" : "play"} size="xs" />
          {rotating ? "Stop highlighting questions" : "Highlight questions"}
        </Button>
      </div>

      <div className="ab-out" aria-live="polite" aria-busy={state.status === "loading"}>
        {state.status === "loading" ? (
          <p className="ab-wait">
            <span className="spin" aria-hidden="true" />
            Looking up public records…
          </p>
        ) : null}
        {state.status === "done" ? (
          <article className="ab-a" aria-label="Answer">
            <p className="ab-q">{state.question}</p>
            {state.result.ok ? (
              <>
                <MarkdownAnswer markdown={state.result.answer_markdown} />
                {state.result.sources.length > 0 ? (
                  <ol className="ab-src">
                    {state.result.sources.slice(0, 4).map((source, index) => (
                      <li key={`${source.url}-${index}`}>
                        {source.url.startsWith("/") ? <Link href={source.url}>{source.title}</Link> : <ExtLink href={source.url}>{source.title || source.url}</ExtLink>}
                      </li>
                    ))}
                  </ol>
                ) : null}
              </>
            ) : (
              <p>
                The AI tool could not answer right now. <Link href="/states">Browse state records</Link>
              </p>
            )}
            <p className="ab-more">
              <Link href={`/ask?q=${encodeURIComponent(state.question)}`}>Open in the AI Tool</Link>
            </p>
          </article>
        ) : null}
      </div>
    </div>
  );
}
