"use client";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Button, Icon, NavigationLink as Link } from "@/components/ui";
import { LocationControl } from "@/components/tv/client/LocationControl";
import { askContext, askHref, type AskContext } from "@/lib/askContext";
import { askDocked, useAskDrawer } from "@/lib/useAskDrawer";
import { usePlace } from "@/lib/usePlace";

const AskChat = dynamic(() => import("@/components/chat").then(mod => mod.AskChat), { ssr: false });

function pagePrompts(fallback: string[]): string[] {
  const node = document.querySelector("[data-ask-prompts]");
  if (!node) return fallback;
  try {
    const parsed = JSON.parse(node.getAttribute("data-ask-prompts") ?? "") as unknown;
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string" && item.trim().length > 0) : fallback;
  } catch {
    return fallback;
  }
}

function currentContext(national: string[]): AskContext {
  return askContext(window.location.pathname, window.location.search, national);
}

export function AskDock({ national }: { national: string[] }) {
  const path = usePathname();
  if (path === "/ask") return null;
  return <AskDockReady national={national} />;
}

function AskDockReady({ national }: { national: string[] }) {
  const path = usePathname();
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const fab = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const launcher = useRef<HTMLElement | null>(null);
  const seenHref = useRef("");
  const [href, setHref] = useState("");
  const [open, setOpen] = useState(false);
  const [ready, setReady] = useState(false);
  const [modal, setModal] = useState(false);
  const [context, setContext] = useState<AskContext>(() => ({ key: "national", label: THE_VOTE_AI, prompts: national, href: "/ask" }));
  const [live, setLive] = useState<AskContext>(context);
  const [question, setQuestion] = useState("");
  const [questionId, setQuestionId] = useState(0);
  const locator = usePlace();
  const refreshPlace = locator.refresh;
  useAskDrawer(open, modal, dialog);

  const close = useCallback(() => {
    setOpen(false);
    const back = launcher.current?.isConnected ? launcher.current : fab.current;
    queueMicrotask(() => back?.focus());
  }, []);

  const openDrawer = useCallback((nextQuestion: string, from: HTMLElement | null, next = currentContext(national)) => {
    launcher.current = from;
    refreshPlace();
    setContext({ ...next, prompts: pagePrompts(next.prompts) });
    setLive(currentContext(national));
    setModal(!askDocked());
    setQuestion(nextQuestion);
    setQuestionId(id => id + 1);
    setReady(true);
    setOpen(true);
  }, [refreshPlace, national]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (modal) return;
      const active = document.activeElement;
      if (active && active !== document.body && !dialog.current?.contains(active)) return;
      event.preventDefault();
      close();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, modal, close]);

  useEffect(() => {
    if (!open) return;
    const media = window.matchMedia("(min-width:1280px)");
    const sync = () => setModal(!media.matches);
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, [open]);

  useEffect(() => {
    const sync = () => setHref(`${window.location.pathname}${window.location.search}`);
    sync();
    window.addEventListener("popstate", sync);
    const later = () => window.setTimeout(sync, 0);
    window.addEventListener("click", later);
    return () => {
      window.removeEventListener("popstate", sync);
      window.removeEventListener("click", later);
    };
  }, [path]);

  useEffect(() => {
    if (!href || seenHref.current === href) return;
    const first = !seenHref.current;
    seenHref.current = href;
    if (first || !open) return;
    setLive(askContext(window.location.pathname, window.location.search, national));
    if (modal) close();
  }, [href, open, modal, close, national]);

  useEffect(() => {
    if (!open) return;
    let frames = 0;
    let id = 0;
    const focus = () => {
      if (modal) {
        heading.current?.focus();
        return;
      }
      const input = dialog.current?.querySelector("input");
      if (input) {
        input.focus();
        return;
      }
      if (frames++ < 40) id = requestAnimationFrame(focus);
    };
    focus();
    return () => cancelAnimationFrame(id);
  }, [open, modal, ready]);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[data-ask][href]") : null;
      if (!link) return;
      event.preventDefault();
      openDrawer(new URL(link.href).searchParams.get("q") ?? "", link);
    };
    window.addEventListener("click", onClick, true);
    return () => window.removeEventListener("click", onClick, true);
  }, [openDrawer]);

  useEffect(() => {
    if (!open || !modal) return;
    const onClick = (event: MouseEvent) => {
      const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>(".ask-drawer a[href]") : null;
      if (!link) return;
      close();
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, [open, modal, close]);

  const switched = open && !modal && live.key !== context.key;
  const general = !context.raceId && !context.state;
  return (
    <>
      <button
        ref={fab}
        type="button"
        className="ask-fab"
        aria-label="AI chat"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls="ask-drawer"
        hidden={open}
        onClick={() => openDrawer("", fab.current)}
      >
        <Icon name="ask" size="sm" />
        <span>AI</span>
      </button>
      <dialog
        ref={dialog}
        id="ask-drawer"
        className="ask-drawer"
        aria-labelledby={titleId}
        onCancel={event => { event.preventDefault(); close(); }}
        onClick={event => { if (modal && event.target === event.currentTarget) close(); }}
      >
        <div className="ask-drawer-h">
          <h2 id={titleId} ref={heading} tabIndex={-1}>{context.label}</h2>
          <Link className="ask-full" href={askHref(context)}>Open full page</Link>
          <Button variant="icon" aria-label="Close" leadingIcon="close" onClick={close} />
        </div>
        {switched ? <button type="button" className="ask-switch" onClick={() => openDrawer("", null, { ...live, prompts: pagePrompts(live.prompts) })}>Switch to {live.label}</button> : null}
        {ready ? (
          <AskChat
            key={context.key}
            variant="panel"
            question={question}
            questionId={questionId}
            prompts={context.prompts}
            state={context.state}
            raceId={context.raceId}
            place={context.raceId ? context.label : undefined}
            savedPlace={general ? locator.place : context.state && !context.raceId ? null : undefined}
            control={general ? <LocationControl place={locator} /> : undefined}
            onPlace={general ? locator.connect : undefined}
          />
        ) : null}
      </dialog>
    </>
  );
}

const THE_VOTE_AI = "THE VOTE AI";
