"use client";
import { Button, CorrectionForm, Icon, Sheet, TextLink } from "@/components/ui"; import { openReport, type ReportTarget } from "@/lib/device"; import { useSummary } from "@/lib/useSummary";
import { useEffect, useState } from "react";
export function ReportButton({ candidateId, className, children }: { candidateId?: string; className?: string; children?: React.ReactNode; }) { return (<Button variant="ghost" size="sm" className={className} type="button" onClick={() => openReport({ candidateId })}>{children ?? (<><Icon name="flag" size="sm" />Report an error</>)}</Button>); }
export function ReportDialog() {
  const [target, setTarget] = useState<ReportTarget>();
  useEffect(() => {
    const show = (event: Event) => setTarget({ ...(event as CustomEvent<ReportTarget>).detail, page: location.pathname });
    window.addEventListener("tv:report", show);
    return () => window.removeEventListener("tv:report", show); }, []);
  return <Sheet title="Report an error" open={!!target} onClose={() => setTarget(undefined)}><CorrectionForm candidateId={target?.candidateId} source={target?.page ?? null} /></Sheet>; }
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
