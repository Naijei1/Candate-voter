"use client";
import { SourceText } from "@/components/tv/SourceText"; import { Button, Chip, Input, NavigationLink as Link, TextLink } from "@/components/ui";
import { type History, saveSession, applyAskBinding, empty, readSession, useSend } from "@/lib/chat-hooks";
import { type ChatContextInput, type ChatSource, type InlineNode, askHistoryKey, citationLink, displayText, errorCopy, parseMarkdown, readZip, resolveEntities, basePathFromEnv, stateMentionedIn } from "@/lib/client";
import { chatPlaceContext, type AskPlace } from "@/lib/askPlace";
import React, { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
export function useChat(persist = true) {
  const [state, render] = useState(empty); const current = useRef(state); const active = useRef<AbortController | null>(null);
  const resolved = useRef<ChatContextInput>({}); const update = useCallback((patch: Partial<History>) => {
    current.current = { ...current.current, ...patch }; render(current.current); }, []);
  const setDraft = useCallback((draft: string) => update({ draft }), [update]); const syncBinding = useCallback((key: string) => {
    if (current.current.bindingKey === key) return;
    const next = applyAskBinding(current.current, key, persist ? readSession() : null); active.current?.abort(); active.current = null;
    resolved.current = {}; update({ threadId: undefined, ...next.state }); }, [persist, update]);
  useEffect(() => { if (persist) saveSession(state); }, [persist, state]);
  const cancel = useCallback(() => {
    if (!active.current) return; active.current.abort(); active.current = null;
    const { turns } = current.current; const user = turns.at(-2);
    if (user?.role === "user") update({ draft: user.text, turns: turns.slice(0, -2) }); }, [update]);
  const send = useSend(current, active, resolved, update, cancel);
  const clearResolved = useCallback(() => { resolved.current = {}; }, []);
  function retry(context: ChatContextInput) { const last = state.turns.at(-1); const user = state.turns.at(-2); if (last && "kind" in last && last.kind !== "bad_request" && user?.role === "user") return send(user.text, context, true); }
  const last = state.turns.at(-1);
  return { ...state, ready: !!state.bindingKey, pending: last?.role === "assistant" && last.status === "loading", send, retry, cancel, setDraft, syncBinding, clearResolved }; }
export function MarkdownAnswer({ markdown, sources = [] }: { markdown: string; sources?: ChatSource[] }) {
  const [origin, setOrigin] = useState<string>();
  useEffect(() => setOrigin(window.location.origin), []);
  const blocks = parseMarkdown(displayText(markdown), { origin, basePath: basePathFromEnv() });
  if (blocks.length === 0) return null;
  return (<div className="space-y-2">{blocks.map((block, index) => {
        if (block.type === "h") {
          const Tag = block.level === 1 ? "h2" : block.level === 2 ? "h3" : "h4";
          return (<Tag key={index} className="font-semibold tracking-tight"><Inlines sources={sources} nodes={block.inlines} /></Tag> ); }
        if (block.type === "ul" || block.type === "ol") {
          const Tag = block.type; return (<Tag key={index} className={`${block.type === "ol" ? "list-decimal" : "list-disc"} space-y-1 pl-5`} >
              {block.items.map((item, itemIndex) => (<li key={itemIndex}><Inlines sources={sources} nodes={item} /></li> ))}</Tag> ); }
        return (<p key={index}>{block.lines.map((line, lineIndex) => (<span key={lineIndex}>{lineIndex > 0 ? <br /> : null}
                <Inlines sources={sources} nodes={line} /></span> ))}</p> ); })}</div> ); }
function Inlines({ nodes, sources }: { nodes: InlineNode[]; sources: ChatSource[] }): ReactNode { return nodes.map((node, index) => {
    if (node.type === "text") return node.text.split(/(\[S\d+\])/g).map((part, i) => {
      const source = i % 2 && sources[Number(part.slice(2, -1)) - 1]; const link = source && citationLink(source.url);
      if (!link || !source) return part;
      if (link.external) return <span key={i} className="citation">{part}</span>;
      return <Link key={i} href={link.href} className="citation">{part}</Link>; });
    const children = <Inlines sources={node.type === "link" ? [] : sources} nodes={node.children} />;
    if (node.type === "bold") return <strong key={index} className="font-semibold">{children}</strong>;
    if (node.external) return <span key={index}>{children}</span>;
    const hit = sources.findIndex(source => source.url === node.href);
    return hit < 0 ? <Link key={index} href={node.href}>{children}</Link> : <Link key={index} href={node.href} className="citation">[S{hit + 1}]</Link>; }); }

function Sources({ sources }: { sources: ChatSource[]; }) {
  if (!sources.length) return null;
  return (<details><summary className="min-h-11 cursor-pointer py-3">Sources</summary><ul>{sources.map((source, i) => (<li key={source.url}>[S{i + 1}]{" "}
            {source.url.startsWith("/")
              ? <TextLink href={source.url}>{source.title}</TextLink>
              : <SourceText href={source.url}>{source.title}</SourceText>}</li> ))}</ul></details> ); }
type AskChatProps = { question?: string; compact?: boolean; raceId?: string; cycle?: number; place?: string; prompts: string[]; state?: string; savedPlace?: AskPlace | null; header?: ReactNode; };
export function applyAskQuestion(question: string, turnCount: number, setDraft: (text: string) => void, submit: (text: string) => void) { if (!question.trim()) return; if (turnCount) setDraft(question); else submit(question); }
export function AskChat({ question = "", prompts, state, raceId, cycle, compact, place, savedPlace, header }: AskChatProps) {
  const chat = useChat(!compact && !raceId); const input = useRef<HTMLInputElement>(null);
  const handled = useRef(""); const { syncBinding, ready, setDraft, send: submit, pending, turns, clearResolved, cancel } = chat;
  const located = savedPlace !== undefined;
  useEffect(() => syncBinding(askHistoryKey({ state: located ? undefined : state, raceId, cycle })), [syncBinding, state, raceId, cycle, located]);
  const placeKey = savedPlace ? `${savedPlace.state}|${savedPlace.district ?? ""}|${savedPlace.zip ?? ""}` : "";
  const priorPlace = useRef(placeKey);
  useEffect(() => {
    if (!located) return;
    if (priorPlace.current && priorPlace.current !== placeKey) cancel();
    priorPlace.current = placeKey;
    clearResolved();
  }, [located, placeKey, clearResolved, cancel]);
  const contextFor = useCallback((text: string) => {
    if (located) {
      const next = chatPlaceContext({ message: text, saved: savedPlace, pageState: state, mentioned: stateMentionedIn, zipIn: value => readZip(value.replace(/\$\s*[\d,.]+/g, "").match(/\b(\d{5})(?:-\d{4})?\b/)?.[1]) });
      return { raceId, cycle, ...next };
    }
    const parsed = compact ? resolveEntities(text) : undefined;
    return { raceId, cycle: parsed?.cycle ?? cycle, state: parsed?.zip ? undefined : parsed?.state ?? state };
  }, [located, savedPlace, state, raceId, cycle, compact]);
  useEffect(() => {
    if (!ready || pending || handled.current === question) return; handled.current = question;
    applyAskQuestion(question, turns.length, setDraft, text => void submit(text, contextFor(text)));
  }, [ready, pending, question, turns.length, setDraft, submit, contextFor]);
  function send(text: string) { if (chat.pending || !text.trim() || !input.current?.form?.reportValidity()) return; void chat.send(text, contextFor(text)); input.current.focus(); }
  const last = turns.at(-1); const retryAt = last && "retryAt" in last ? last.retryAt ?? 0 : 0; const [now, setNow] = useState(Date.now);
  useEffect(() => { if (retryAt <= now) return; const timer = setTimeout(() => setNow(Date.now()), Math.max(0, retryAt - Date.now())); return () => clearTimeout(timer); }, [retryAt, now]);
  const previous = turns.at(-2); const lastQuestion = previous?.role === "user" ? previous.text : "";
  function chips(items: string[]) { return (<div className="mt-4 flex flex-wrap gap-2">{items.map(text => (<Chip key={text} disabled={chat.pending} onClick={() => send(text)}>
            {text}</Chip> ))}</div> ); }
  return (<div className="card composer">{header}{raceId && <h2 className="text-lg">Ask about this race</h2>}
      <div aria-live="polite" className="my-3 grid min-w-0 gap-3 empty:hidden">{chat.turns.map((turn, index) => {
          if (turn.role === "user") return <p key={turn.id} className="question">{turn.text}</p>;
          if (turn.status === "loading") return <p key={turn.id}>Looking up records…</p>;
          if (turn.status === "error") { return (<div key={turn.id}>{errorCopy(turn.kind, turn.retryAfterSeconds)}
                {turn.kind !== "bad_request" && index === chat.turns.length - 1 && (
                  <Chip disabled={retryAt > now} onClick={() => void chat.retry(contextFor(lastQuestion))}>Retry</Chip> )}</div> ); }
          if (!turn.markdown) return null;
          return (<article className="prose" key={turn.id}><MarkdownAnswer markdown={turn.markdown} sources={turn.sources} /><Sources sources={turn.sources} />
              {turn.suggestions && chips(turn.suggestions)}</article> ); })}</div>
      <form className="ask-form flex min-w-0 flex-wrap gap-3 sm:flex-nowrap" onSubmit={event => { event.preventDefault(); send(chat.draft); }} aria-label="Ask THE VOTE">
        <div className="order-first min-w-0 basis-full sm:order-none sm:flex-1"><Input
            hideLabel label={place ? `Your question about ${place}` : "Your question"} ref={input} placeholder={turns.length ? "Ask a follow-up…" : "Ask about a race..."} maxLength={compact || raceId ? 300 : 2000} value={chat.draft} onChange={e => setDraft(e.target.value)} /></div>
        {pending
          ? <Button className="flex-1 sm:flex-none" variant="primary" onClick={chat.cancel}>Cancel</Button>
          : <Button className="flex-1 sm:flex-none" variant="primary" type="submit">Ask</Button>}</form>{!turns.length && chips(prompts)}</div> ); }
