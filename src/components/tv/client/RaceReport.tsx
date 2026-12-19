"use client";
import { TextLink } from "@/components/ui";
import { useSummary } from "@/lib/hooks";
export function RaceReport({ raceId, compareHref }: { raceId: string; compareHref: string | null }) { const summary = useSummary(raceId); return (<div aria-live="polite" aria-busy={summary === undefined}>
      {summary === undefined ? (<p className="flex items-center gap-2 mt-6 muted"> <span className="w-4 h-4 rounded-ui" aria-hidden="true" /> Checking the records…
        </p>) : summary === null ? (<p className="muted">No checked agree-or-differ points for this race yet. The issue rows above show what each candidate said.{compareHref ? (<>{" "}<TextLink href={compareHref}>Read the full statements</TextLink></>) : null}</p>) : (<>
          <div className="grid gap-4"> {(["agree", "differ"] as const).map(kind => (<div key={kind}>
                <h3><span className={`inline-flex items-center min-h-6 p-3 font-semibold ${kind}`}>{kind === "agree" ? "Agree on" : "Differ on"}</span></h3>
                {summary[kind].length ? (<ul role="list">{summary[kind].slice(0, 3).map(claim => <li key={claim.text}>{claim.text}</li>)}</ul>) : (<p className="muted">No checked point of {kind === "agree" ? "agreement" : "difference"}.</p>)}</div>))}
          </div> <p className="mt-3 muted">Written by the AI comparison and checked against each cited record.</p> </>)}</div>); }
