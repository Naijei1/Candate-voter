"use client";
import { SourceText } from "@/components/tv/SourceText"; import { Button, Icon, Input, NavigationLink as Link, TextLink } from "@/components/ui";
import { type History, saveSession, applyAskBinding, empty, readSession, useSend, SESSION_KEY, RACE_SESSION_KEY } from "@/lib/chat-hooks";
import { type ChatContextInput, type ChatSource, type InlineNode, askHistoryKey, citationLink, displayText, errorCopy, parseMarkdown, readZip, basePathFromEnv, stateMentionedIn } from "@/lib/client";
import { attachCitations } from "@/lib/chat-citations";
import { chatPlaceContext, placeFromChat, type AskPlace } from "@/lib/askPlace";
import { askQuestionToken } from "@/lib/askContext";
import React, { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
export function useChat(persist = true, storageKey = SESSION_KEY, onResolved?: (message: string, context: ChatContextInput) => void) {
  const [state, render] = useState(empty); const current = useRef(state); const active = useRef<AbortController | null>(null);
  const resolved = useRef<ChatContextInput>({}); const resolvedFn = useRef(onResolved); resolvedFn.current = onResolved; const update = useCallback((patch: Partial<History>) => {
    current.current = { ...current.current, ...patch }; render(current.current); }, []);
  const setDraft = useCallback((draft: string) => update({ draft }), [update]); const syncBinding = useCallback((key: string) => {
    if (current.current.bindingKey === key) return;
    const next = applyAskBinding(current.current, key, persist ? readSession(storageKey) : null); active.current?.abort(); active.current = null;
    resolved.current = {}; update({ threadId: undefined, ...next.state }); }, [persist, storageKey, update]);
  useEffect(() => { if (persist) saveSession(state, storageKey); }, [persist, state, storageKey]);
  const cancel = useCallback(() => {
    if (!active.current) return; active.current.abort(); active.current = null;
    const { turns } = current.current; const user = turns.at(-2);
    if (user?.role === "user") update({ draft: user.text, turns: turns.slice(0, -2) }); }, [update]);
  const send = useSend(current, active, resolved, update, cancel, (message, context) => resolvedFn.current?.(message, context));
  const clearResolved = useCallback(() => { resolved.current = {}; }, []);
  function retry(context: ChatContextInput) { const last = state.turns.at(-1); const user = state.turns.at(-2); if (last && "kind" in last && last.kind !== "bad_request" && user?.role === "user") return send(user.text, context, true); }
  const last = state.turns.at(-1);
  return { ...state, ready: !!state.bindingKey, pending: last?.role === "assistant" && last.status === "loading", send, retry, cancel, setDraft, syncBinding, clearResolved }; }
export function MarkdownAnswer({ markdown, sources = [] }: { markdown: string; sources?: ChatSource[] }) {
  const [origin, setOrigin] = useState<string>();
  useEffect(() => setOrigin(window.location.origin), []);
  const blocks = attachCitations(parseMarkdown(displayText(markdown), { origin, basePath: basePathFromEnv() }), sources);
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
  return (<details className="cites"><summary>Sources<span className="cites-n">{sources.length}</span></summary>
    <ul>{sources.map((source, i) =>
      (<li key={source.url}><span className="cites-i">[S{i + 1}]</span>
        {source.url.startsWith("/")
          ? <TextLink href={source.url}>{source.title}</TextLink>
          : <SourceText href={source.url}>{source.title}</SourceText>}</li>))}</ul></details> ); }
function Prompts({ label, items, disabled, onPick }: { label: string; items: string[]; disabled: boolean; onPick: (text: string) => void }) {
  if (!items.length) return null;
  return (<div className="prompts-w" role="group" aria-label={label}>
    <p className="chat-label" aria-hidden="true">{label}</p>
    <div className="ask-rows">{items.map(text => (
      <button key={text} type="button" className="ask-row" disabled={disabled} onClick={() => onPick(text)}><span>{text}</span><Icon name="arrow" size="xs" /></button>))}</div>
  </div>);
}
type AskChatProps = { question?: string; questionId?: number; variant?: "page" | "panel"; raceId?: string; cycle?: number; place?: string; prompts: string[]; state?: string; savedPlace?: AskPlace | null; header?: ReactNode; intro?: ReactNode; control?: ReactNode; onPlace?: (place: AskPlace) => void; };
export function applyAskQuestion(question: string, turnCount: number, setDraft: (text: string) => void, submit: (text: string) => void) { if (!question.trim()) return; if (turnCount) setDraft(question); else submit(question); }
export function AskChat({ question = "", questionId = 0, variant = "page", prompts, state, raceId, cycle, place, savedPlace, header, intro, control, onPlace }: AskChatProps) {
  const storageKey = raceId ? RACE_SESSION_KEY : SESSION_KEY;
  const placeFn = useRef(onPlace); placeFn.current = onPlace;
  const chat = useChat(true, storageKey, (message, context) => { const next = placeFromChat(message, context); if (next) placeFn.current?.(next); }); const input = useRef<HTMLInputElement>(null); const log = useRef<HTMLDivElement>(null);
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
    return { raceId, cycle, state };
  }, [located, savedPlace, state, raceId, cycle]);
  useEffect(() => {
    const token = askQuestionToken(question, questionId);
    if (!ready || pending || handled.current === token) return; handled.current = token;
    applyAskQuestion(question, turns.length, setDraft, text => void submit(text, contextFor(text)));
  }, [ready, pending, question, questionId, turns.length, setDraft, submit, contextFor]);
  function send(text: string) { if (chat.pending || !text.trim() || !input.current?.form?.reportValidity()) return; void chat.send(text, contextFor(text)); input.current.focus();
    requestAnimationFrame(() => log.current?.querySelector(".chat-q:nth-last-child(2)")?.scrollIntoView({ block: "start" })); }
  const last = turns.at(-1); const retryAt = last && "retryAt" in last ? last.retryAt ?? 0 : 0; const [now, setNow] = useState(Date.now);
  useEffect(() => { if (retryAt <= now) return; const timer = setTimeout(() => setNow(Date.now()), Math.max(0, retryAt - Date.now())); return () => clearTimeout(timer); }, [retryAt, now]);
  const previous = turns.at(-2); const lastQuestion = previous?.role === "user" ? previous.text : "";
  const answered = last?.role === "assistant" && last.status !== "loading" && last.status !== "error" ? last : undefined;
  const asks = turns.length ? answered?.suggestions ?? [] : prompts;
  return (<div className={`chat chat--${variant}`}>
    {header}
    <div className="chat-body">
      {!turns.length && intro ? <div className="ask-intro">{intro}</div> : null}
      <div ref={log} aria-live="polite" className="chat-log">{turns.map((turn, index) => {
          if (turn.role === "user") return <p key={turn.id} className="chat-q"><span className="sr">You asked: </span>{turn.text}</p>;
          if (turn.status === "loading") return <p key={turn.id} className="chat-wait"><span className="ui-spinner" aria-hidden="true" />Looking up records…</p>;
          if (turn.status === "error") { return (<div key={turn.id} className="chat-err"><Icon name="warn" size="sm" /><div><p>{errorCopy(turn.kind, turn.retryAfterSeconds)}</p>
                {turn.kind !== "bad_request" && index === chat.turns.length - 1 && (
                  <Button variant="secondary" disabled={retryAt > now} onClick={() => { void chat.retry(contextFor(lastQuestion)); input.current?.focus(); }}>Retry</Button> )}</div></div> ); }
          if (!turn.markdown) return null;
          return (<article className="prose chat-a" key={turn.id}><MarkdownAnswer markdown={turn.markdown} sources={turn.sources} /><Sources sources={turn.sources} /></article> ); })}</div>
      <Prompts label={turns.length ? "Keep asking" : "Try asking"} items={asks} disabled={pending} onPick={send} />
    </div>
    <form className="ask-form min-w-0" aria-label="Ask THE VOTE" onSubmit={event => { event.preventDefault(); send(chat.draft); }}>
      {control}
      <div className="ask-bar">
        <div className="min-w-0 flex-1"><Input
            hideLabel label={place ? `Your question about ${place}` : "Your question"} ref={input} placeholder={turns.length ? "Ask a follow-up…" : "Ask about a race..."} maxLength={raceId ? 300 : 2000} value={chat.draft} onChange={e => setDraft(e.target.value)} /></div>
        {pending
          ? <Button key="cancel" className="ask-send" variant="secondary" aria-label="Cancel" leadingIcon="close" onClick={chat.cancel} />
          : <Button key="ask" className="ask-send" variant="primary" type="submit" aria-label="Ask" leadingIcon="send" />}
      </div>
    </form>
  </div>); }
