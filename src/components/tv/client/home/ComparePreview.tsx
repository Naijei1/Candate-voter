"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { withBasePath } from "@/lib/base-path";
import type { CompareRace, CompareSide, HomePerson } from "@/lib/tv/home";
import { initials } from "@/lib/tv/party";
import { ExtLink } from "../../ExtLink";
import { Icon } from "../../Icon";

type Claim = { text: string };
type Summary = { mode: "ai" | "records"; differ: Claim[]; agree: Claim[] };

function Face({ person }: { person: HomePerson }) {
  return (
    <div className="cp-who">
      <span className={`cp-ph ${person.party}`}>{person.photo ? <img src={person.photo} alt="" loading="lazy" width={112} height={112} /> : <span className="ini">{initials(person.name)}</span>}</span>
      <p className="cp-n">
        <Link href={person.href}>{person.name}</Link>
      </p>
      <p className={`pt ${person.party}`}>
        {person.partyTag}
        {person.won ? <span className="won-h">Won</span> : null}
      </p>
    </div>
  );
}

function Said({ who, side }: { who: string; side: CompareSide }) {
  if (!side) return <p className="cp-s none">No statement from {who} in our records.</p>;
  return (
    <p className="cp-s">
      <span className="cp-sw">{who}: </span>
      {side.text}.{" "}
      <ExtLink className="cp-src" href={side.source.url}>
        Source
      </ExtLink>
    </p>
  );
}

function status(a: CompareSide, b: CompareSide, aLast: string, bLast: string): { cls: string; text: string } {
  if (a && b) return { cls: "both", text: "Both on record" };
  if (a) return { cls: "one", text: `Only ${aLast} on record` };
  if (b) return { cls: "one", text: `Only ${bLast} on record` };
  return { cls: "none", text: "Not on record" };
}

/** Pick a race and two candidates; each issue shows both sourced statements side by side. */
export function ComparePreview({ issues, races, initial }: { issues: Array<{ id: string; label: string }>; races: CompareRace[]; initial: string }) {
  const base = useId().replace(/:/g, "");
  const [raceId, setRaceId] = useState(initial);
  const race = races.find((row) => row.raceId === raceId) ?? races[0];
  const [aId, setA] = useState(race.people[0].id);
  const [bId, setB] = useState(race.people[1].id);
  const [summary, setSummary] = useState<Summary | null>(null);
  const contactRef = useRef<HTMLDialogElement>(null);
  const a = race.people.find((person) => person.id === aId) ?? race.people[0];
  const b = race.people.find((person) => person.id === bId && person.id !== a.id) ?? race.people.find((person) => person.id !== a.id)!;

  useEffect(() => {
    setSummary(null);
    const controller = new AbortController();
    fetch(withBasePath(`/api/compare?race=${encodeURIComponent(raceId)}`), { signal: controller.signal, headers: { accept: "application/json" } })
      .then((response) => (response.ok ? response.json() : null))
      .then((body: Summary | null) => {
        if (body && body.mode === "ai") setSummary(body);
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [raceId]);

  const rows = issues.map((issue) => ({ issue, a: race.stances[a.id]?.[issue.id] ?? null, b: race.stances[b.id]?.[issue.id] ?? null }));
  const both = rows.filter((row) => row.a && row.b).length;

  return (
    <div className="cp">
      <div className="cp-pick">
        <div className="field">
          <label htmlFor={`${base}-race`}>Race</label>
          <select
            id={`${base}-race`}
            className="input"
            value={race.raceId}
            onChange={(event) => {
              const next = races.find((row) => row.raceId === event.target.value)!;
              setRaceId(next.raceId);
              setA(next.people[0].id);
              setB(next.people[1].id);
            }}
          >
            {races.map((row) => (
              <option key={row.raceId} value={row.raceId}>
                {row.title}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor={`${base}-a`}>First candidate</label>
          <select id={`${base}-a`} className="input" value={a.id} onChange={(event) => setA(event.target.value)}>
            {race.people.map((person) => (
              <option key={person.id} value={person.id} disabled={person.id === b.id}>
                {person.name}
              </option>
            ))}
          </select>
        </div>
        <span className="cp-vs" aria-hidden="true">
          VS
        </span>
        <div className="field">
          <label htmlFor={`${base}-b`}>Second candidate</label>
          <select id={`${base}-b`} className="input" value={b.id} onChange={(event) => setB(event.target.value)}>
            {race.people.map((person) => (
              <option key={person.id} value={person.id} disabled={person.id === a.id}>
                {person.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="cp-g" aria-live="polite">
        <Face person={a} />
        <div className="cp-box">
          <h3 className="sr">
            {a.name} and {b.name}, issue by issue
          </h3>
          <ul role="list">
            {rows.map((row) => {
              const chip = status(row.a, row.b, a.last, b.last);
              return (
                <li key={row.issue.id} className="cp-row">
                  <div className="cp-i">
                    <h4>{row.issue.label}</h4>
                    <span className={`cp-chip ${chip.cls}`}>{chip.text}</span>
                  </div>
                  <div className="cp-a">
                    <Said who={a.last} side={row.a} />
                  </div>
                  <div className="cp-b">
                    <Said who={b.last} side={row.b} />
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="cp-sum">
            Both on record on {both} of {rows.length} issues.
          </p>
        </div>
        <Face person={b} />
      </div>

      {summary && (summary.differ.length > 0 || summary.agree.length > 0) ? (
        <div className="cp-ai">
          <p className="cp-ai-h">
            <Icon name="ask" size="sm" />
            From the AI comparison of this race’s records, checked against each cited source
          </p>
          <div className="cp-ai-g">
            {summary.differ.length > 0 ? (
              <div>
                <h4>
                  <span className="cp-chip differ">Differ</span>
                </h4>
                <ul role="list">
                  {summary.differ.slice(0, 3).map((claim) => (
                    <li key={claim.text}>{claim.text}</li>
                  ))}
                </ul>
              </div>
            ) : null}
            {summary.agree.length > 0 ? (
              <div>
                <h4>
                  <span className="cp-chip agree">Agree</span>
                </h4>
                <ul role="list">
                  {summary.agree.slice(0, 3).map((claim) => (
                    <li key={claim.text}>{claim.text}</li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      <div className="cp-act">
        <Link className="btn ghost" href={`/races/${race.raceId}/compare?a=${a.id}&b=${b.id}`}>
          Full comparison
          <Icon name="arrow" size="sm" />
        </Link>
        <button className="btn red" type="button" aria-haspopup="dialog" onClick={() => contactRef.current?.showModal()}>
          <Icon name="send" size="sm" />
          Contact a candidate with AI
        </button>
      </div>

      <dialog
        className="sheet cp-dlg"
        ref={contactRef}
        aria-labelledby={`${base}-ct`}
        onClick={(event) => {
          if (event.target === contactRef.current) contactRef.current?.close();
        }}
      >
        <div className="sh-h">
          <h2 id={`${base}-ct`}>Contact a candidate</h2>
          <button className="icon-btn" type="button" aria-label="Close" onClick={() => contactRef.current?.close()}>
            <Icon name="close" />
          </button>
        </div>
        <div className="sh-b">
          <p>
            <span className="soon">Coming next</span> An AI helper that drafts your message, such as “I want you to vote this way.” You will read and send it yourself.
          </p>
          <p>Until then, reach them through their own websites:</p>
          <ul className="cp-sites" role="list">
            {[a, b].map((person) => (
              <li key={person.id}>
                {person.site ? (
                  <ExtLink href={person.site} icon>
                    {person.name}
                  </ExtLink>
                ) : (
                  <span>{person.name}: no website in our records.</span>
                )}
              </li>
            ))}
          </ul>
        </div>
      </dialog>
    </div>
  );
}
