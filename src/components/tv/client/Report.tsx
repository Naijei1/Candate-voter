"use client";
import { useSummary } from "@/lib/compare/useSummary"; import { Sheet, Button, Input, Textarea } from "@/components/ui"; import { useEffect, useRef, useState } from "react";
import { withBasePath } from "@/lib/base-path"; import { Icon } from "@/components/ui/Icon"; import { openReport, toast, type ReportTarget } from "@/components/tv/client/device";
import { TextLink } from "@/components/ui/TextLink";
const MAX_NOTE = 2000;
export function ReportButton({ candidateId, className, children }: { candidateId?: string; className?: string; children?: React.ReactNode; }) { return (<Button variant="ghost" size="sm" className={className} type="button" onClick={() => openReport({ candidateId })}>{children ?? (<><Icon name="flag" size="sm" />Report an error</>)}</Button>); }
export function ReportDialog() { const [open, setOpen] = useState(false); const whatRef = useRef<HTMLTextAreaElement>(null); const [target, setTarget] = useState<ReportTarget>({}); const [page, setPage] = useState("");
  const [sending, setSending] = useState(false); const [error, setError] = useState<string | null>(null); useEffect(() => { const onOpen = (event: Event) => {
      const detail = ((event as CustomEvent).detail ?? {}) as ReportTarget; setTarget(detail); setError(null); setPage(`${document.title.replace(/ · THE VOTE$/, "")} (${location.pathname})`); setOpen(true); };
    window.addEventListener("tv:report", onOpen); return () => window.removeEventListener("tv:report", onOpen); }, []); const submit = async (event: React.FormEvent<HTMLFormElement>) => { event.preventDefault();
    const form = event.currentTarget; const data = new FormData(form); const what = String(data.get("what") ?? "").trim(); if (!what) { whatRef.current?.focus(); return; }
    const source = String(data.get("source") ?? "").trim(); const note = [what, source ? `Source: ${source}` : null, `Page: ${page}`].filter(Boolean).join("\n"); if (note.length > MAX_NOTE) {
      setError(`Too long by ${note.length - MAX_NOTE} characters. Shorten the description or the source link.`); whatRef.current?.focus(); return; } setSending(true); setError(null); try {
      const response = await fetch(withBasePath("/api/corrections"), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ candidateId: target.candidateId, note, website: String(data.get("website") ?? "") }), });
      const body = (await response.json().catch(() => ({}))) as { stored?: boolean; message?: string; }; if (!response.ok || body.stored === false) { setError(body.message ?? "Couldn't send. Try again."); return; }
      form.reset(); setOpen(false); toast("Report sent. Thank you."); } catch { setError("Couldn't send. Check your connection and try again."); } finally { setSending(false); } };
  return (<Sheet title="Report an error" open={open} onClose={() => setOpen(false)} initialFocus={whatRef}> <form className="ui-report" onSubmit={submit} noValidate>
        <div className="field"><Textarea label="What is wrong?" ref={whatRef} id="rp-what" name="what" rows={4} required maxLength={1500} placeholder="For example: the filing date for this candidate is wrong…" /></div>
        <div className="field"><Input label="Link to a source that shows the right information (optional)" id="rp-src" name="source" type="url" inputMode="url" autoComplete="off" placeholder="https://" /></div>
        <div className="field"><Input label="Page" id="rp-page" readOnly value={page} /></div>
        <div className="hp" aria-hidden="true"><Input label="Website" id="rp-web" name="website" tabIndex={-1} autoComplete="off" /></div>
        {error ? (<p className="flex gap-2 items-center font-semibold" role="alert">{error}</p>) : null}
        <div className="flex flex-wrap gap-3 items-center"><Button variant="primary" type="submit" disabled={sending}>{sending ? "Sending…" : "Send report"}</Button><Button variant="ghost" type="button" onClick={() => setOpen(false)}>Cancel</Button></div></form></Sheet>); }
export function More({ short, rest, context, className = "mo" }: { short: string; rest: string; context: string; className?: string }) { const [open, setOpen] = useState(false); return (<span className={className}>
      <span>{short}</span> <span hidden={!open}>{rest}</span>{" "}
      <Button size="sm" type="button" aria-expanded={open} onClick={() => setOpen((value) => !value)}><span>{open ? "Less" : "More"}</span><span className="sr"> of {context}</span></Button></span>); }
export function RaceReport({ raceId, compareHref }: { raceId: string; compareHref: string | null }) { const summary = useSummary(raceId); return (<div aria-live="polite" aria-busy={summary === undefined}>
      {summary === undefined ? (<p className="flex items-center gap-2 mt-6 muted"> <span className="w-4 h-4 rounded-ui" aria-hidden="true" /> Checking the records…
        </p>) : summary === null ? (<p className="muted">No checked agree-or-differ points for this race yet. The issue rows above show what each candidate said.{compareHref ? (<>{" "}<TextLink href={compareHref}>Read the full statements</TextLink></>) : null}</p>) : (<>
          <div className="grid gap-4"> {(["agree", "differ"] as const).map(kind => (<div key={kind}>
                <h3><span className={`inline-flex items-center min-h-6 p-3 font-semibold ${kind}`}>{kind === "agree" ? "Agree on" : "Differ on"}</span></h3>
                {summary[kind].length ? (<ul role="list">{summary[kind].slice(0, 3).map(claim => <li key={claim.text}>{claim.text}</li>)}</ul>) : (<p className="muted">No checked point of {kind === "agree" ? "agreement" : "difference"}.</p>)}</div>))}
          </div> <p className="mt-3 muted">Written by the AI comparison and checked against each cited record.</p> </>)}</div>); }
