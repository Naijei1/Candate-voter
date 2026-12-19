"use client";
import { Button, Input, Chip } from "@/components/ui";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { MarkdownAnswer } from "@/components/chat/MarkdownAnswer";
import { ChatCancelled, postChatMessage, type ChatCallResult } from "@/lib/chat/browser";
import { resolveEntities } from "@/lib/chat/entities";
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
    <div className="ab [margin:0_auto] max-w-[860px] [margin-inline:0]" ref={boxRef}>
      <form
        className="ab-f flex items-center gap-[8px] [padding:8px_8px_8px_22px] rounded-[999px] [border:1px_solid_rgb(var(--fg-rgb)_/_25%)] [&:focus-within]:[border-color:#fff] [&_input]:[flex:1] [&_input]:min-w-0 [&_input]:min-h-[52px] [&_input]:[border:0] [&_input]:[background:none] [&_input]:text-(--text) [&_input]:[font:400_18px/1.3_var(--sans)] [&_input:focus-visible]:[outline:none] [@media(max-width:760px)]:rounded-[12px] [@media(max-width:760px)]:[padding:6px_6px_6px_14px] [@media(max-width:760px)]:[&_input]:text-[16px] [@media(max-width:420px)]:flex-wrap [@media(max-width:420px)]:rounded-[12px] [@media(max-width:420px)]:p-[12px] [@media(max-width:420px)]:gap-[8px] [@media(max-width:420px)]:[&_input]:[flex:1_1_100%] [@media(max-width:420px)]:[&_input]:min-h-[48px] [@media(max-width:420px)]:[&_.ui-btn]:[flex:1_1_100%] [@media(max-width:420px)]:[&_.ui-btn]:justify-center [@media(max-width:420px)]:[&_.ui-btn]:min-h-[48px] [box-shadow:none] [background:var(--surface-raised)]"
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

      <div className="ab-chips [&_ul]:flex [&_ul]:flex-wrap [&_ul]:justify-start [&_ul]:[gap:8px_12px] justify-start text-left [&_ul]:text-left [&_p]:text-left mt-[22px] text-center" onMouseEnter={() => setHold(true)} onMouseLeave={() => setHold(false)} onFocus={() => setHold(true)} onBlur={() => setHold(false)}>
        <ul role="list" aria-label="Sample questions">
          {prompts.map((prompt, index) => (
            <li key={prompt}>
              <Chip
                className={`ab-c [&.lit]:font-semibold leading-[1.4] [&.lit]:[background:var(--surface-raised)] [&.lit]:text-(--text) [&.lit]:[border-color:var(--accent-t)] text-[16px] [transition:background-color_.3s,_color_.3s,_border-color_.3s] [padding-block:8px] rounded-[12px] [border-color:transparent] [background:var(--surface)] ${rotating && index === lit ? "lit" : ""}`}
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
        <Button variant="ghost" size="sm" className="mt-[10px] text-[14px] text-(--text-muted)" type="button" onClick={() => setRotating(!rotating)}>
          <Icon name={rotating ? "pause" : "play"} size="xs" />
          {rotating ? "Stop highlighting questions" : "Highlight questions"}
        </Button>
      </div>

      <div className="ab-out [&:empty]:hidden" aria-live="polite" aria-busy={state.status === "loading"}>
        {state.status === "loading" ? (
          <p className="ab-wait flex items-center gap-[10px] mt-[24px] text-(--text-muted) [justify-content:flex-start]">
            <span className="spin w-[18px] h-[18px] rounded-[50%] [border:2px_solid_rgb(var(--fg-rgb)_/_25%)] [border-top-color:#fff] [animation:spin_1s_linear_infinite] motion-reduce:[animation-duration:3s]" aria-hidden="true" />
            Looking up public records…
          </p>
        ) : null}
        {state.status === "done" ? (
          <article className="ab-a mt-[24px] [padding:22px_24px] rounded-[12px] [background:var(--surface)] [border:1px_solid_var(--border)] text-left" aria-label="Answer">
            <p className="ab-q [font:700_18px/1.2_var(--serif)] mb-[10px]">{state.question}</p>
            {state.result.ok ? (
              <>
                <MarkdownAnswer markdown={state.result.answer_markdown} />
                {state.result.sources.length > 0 ? (
                  <ol className="mt-[12px] pl-[20px] [list-style:decimal] text-[16px]">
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
            <p className="ab-more mt-[12px]">
              <Link href={`/ask?q=${encodeURIComponent(state.question)}`}>Open in the AI Tool</Link>
            </p>
          </article>
        ) : null}
      </div>
    </div>
  );
}
