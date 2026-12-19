"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { withBasePath } from "@/lib/base-path";

type Claim = { text: string };
type Summary = { mode: "ai" | "records"; differ: Claim[]; agree: Claim[] };

export function RaceReport({ raceId, compareHref }: { raceId: string; compareHref: string | null }) {
  const [summary, setSummary] = useState<Summary | null | "none">(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch(withBasePath(`/api/compare?race=${encodeURIComponent(raceId)}`), { signal: controller.signal, headers: { accept: "application/json" } })
      .then((response) => (response.ok ? response.json() : null))
      .then((body: Summary | null) => setSummary(body && body.mode === "ai" && (body.agree.length || body.differ.length) ? body : "none"))
      .catch((error: unknown) => {
        if (!(error instanceof DOMException && error.name === "AbortError")) setSummary("none");
      });
    return () => controller.abort();
  }, [raceId]);

  return (
    <div className="rr [&_.ab-wait]:justify-start [&_.ab-wait]:mt-0" aria-live="polite" aria-busy={summary === null}>
      {summary === null ? (
        <p className="ab-wait flex items-center gap-[10px] mt-[24px] text-(--text-muted) [justify-content:flex-start]">
          <span className="spin w-[18px] h-[18px] rounded-[50%] [border:2px_solid_rgb(var(--fg-rgb)_/_25%)] [border-top-color:#fff] [animation:spin_1s_linear_infinite] motion-reduce:[animation-duration:3s]" aria-hidden="true" />
          Checking the records…
        </p>
      ) : summary === "none" ? (
        <p className="rr-none text-(--text-muted) text-[16px]">
          No checked agree-or-differ points for this race yet. The issue rows above show what each candidate said.
          {compareHref ? (
            <>
              {" "}
              <Link href={compareHref}>Read the full statements</Link>
            </>
          ) : null}
        </p>
      ) : (
        <>
          <div className="rr-g [&_ul]:grid [&_ul]:gap-[8px] [&_ul]:mt-[10px] [&_ul]:text-[16px] [&_.rr-none]:mt-[10px] [@media(max-width:760px)]:grid-cols-[1fr] grid [grid-template-columns:1fr_1fr] gap-[16px]">
            {(["agree", "differ"] as const).map(kind => (
              <div key={kind}>
                <h3><span className={`cp-chip [&.both]:[background:transparent] [&.both]:text-(--text) [&.one]:[background:transparent] [&.one]:text-(--text) [&.one]:[border:1px_solid_var(--border-strong)] [&.none]:[background:transparent] [&.none]:text-(--text-subtle) [&.none]:[border:1px_dashed_var(--border-strong)] [&.agree]:[background:#17734B] [&.agree]:[color:#fff] [&.differ]:[background:var(--accent)] [&.differ]:text-(--on-accent) [&.both]:[border:1px_solid_var(--text-muted)] inline-flex items-center min-h-[22px] [padding:0_8px] rounded-[4px] [font:700_14px/1_var(--sans)] tracking-[0] ${kind}`}>{kind === "agree" ? "Agree on" : "Differ on"}</span></h3>
                {summary[kind].length ? (
                  <ul role="list">
                    {summary[kind].slice(0, 3).map(claim => <li key={claim.text}>{claim.text}</li>)}
                  </ul>
                ) : (
                  <p className="rr-none text-(--text-muted) text-[16px]">No checked point of {kind === "agree" ? "agreement" : "difference"}.</p>
                )}
              </div>
            ))}
          </div>
          <p className="mt-[12px] text-[14px] text-(--text-subtle)">Written by the AI comparison and checked against each cited record.</p>
        </>
      )}
    </div>
  );
}
