"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { withBasePath } from "@/lib/base-path";

type Claim = { text: string };
type Summary = { mode: "ai" | "records"; differ: Claim[]; agree: Claim[] };

/** Where the candidates agree and differ. Only claims /api/compare has checked against cited records are shown. */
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
    <div className="rr" aria-live="polite" aria-busy={summary === null}>
      {summary === null ? (
        <p className="ab-wait">
          <span className="spin" aria-hidden="true" />
          Checking the records…
        </p>
      ) : summary === "none" ? (
        <p className="rr-none">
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
          <div className="rr-g">
            <div>
              <h3>
                <span className="cp-chip agree">Agree on</span>
              </h3>
              {summary.agree.length ? (
                <ul role="list">
                  {summary.agree.slice(0, 3).map((claim) => (
                    <li key={claim.text}>{claim.text}</li>
                  ))}
                </ul>
              ) : (
                <p className="rr-none">No checked point of agreement.</p>
              )}
            </div>
            <div>
              <h3>
                <span className="cp-chip differ">Differ on</span>
              </h3>
              {summary.differ.length ? (
                <ul role="list">
                  {summary.differ.slice(0, 3).map((claim) => (
                    <li key={claim.text}>{claim.text}</li>
                  ))}
                </ul>
              ) : (
                <p className="rr-none">No checked point of difference.</p>
              )}
            </div>
          </div>
          <p className="rr-f">Written by the AI comparison and checked against each cited record.</p>
        </>
      )}
    </div>
  );
}
