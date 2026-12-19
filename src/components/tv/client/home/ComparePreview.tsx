"use client";
import { useSummary } from "@/lib/compare/useSummary";
import { TextLink } from "@/components/ui/TextLink";
import { FilterBar, FilterSelect } from "@/components/page/FilterBar";
import { Sheet } from "@/components/ui";

import { useId, useState } from "react";

import { type CompareRace, type CompareSide, type HomePerson } from "@/lib/tv/view";
import { initials } from "@/lib/tv/nav";
import { ExtLink } from "@/components/tv/ExtLink";
import { Icon } from "@/components/ui/Icon";

function Face({ person }: { person: HomePerson; }) {
  return (<div className="cp-who [@media(max-width:1100px)]:[position:static] text-center [position:sticky] [top:calc(var(--hdr-h)_+_24px)]">
      <span className={`cp-ph grid [place-items:center] w-[140px] h-[140px] [margin:0_auto_14px] rounded-[50%] overflow-hidden [background:var(--surface-raised)] [box-shadow:0_0_0_4px_var(--border-strong)] ${person.party}`}>{person.photo ? <img src={person.photo} alt="" loading="lazy" width={112} height={112} /> : <span className="ini">{initials(person.name)}</span>}</span>
      <p className="cp-n [@media(max-width:760px)]:[font-size:18px] [&_a]:[color:var(--text)] [&_a]:no-underline [font:700_22px/1.2_var(--serif)]"><TextLink href={person.href}>{person.name}</TextLink></p>
      <p className={`pt font-semibold ${person.party}`}>
        {person.partyTag}
        {person.won ? <span className="won-h inline-flex items-center ml-2 px-2 py-0.5 font-semibold text-(--text) [border:1px_solid_var(--text-muted)]">Won</span> : null}</p></div>);
}

function Said({ who, side }: { who: string; side: CompareSide; }) {
  if (!side) return <p className="cp-s text-[16px] leading-[1.5] text-(--text) none">No statement from {who} in our records.</p>;
  return (<p className="cp-s text-[16px] leading-[1.5] text-(--text)"><span className="cp-sw [@media(max-width:760px)]:[display:inline] hidden font-bold text-(--text)">{who}: </span>{side.text}.{" "}<ExtLink className="cp-src text-[14px] text-(--link)" href={side.source.url}>Source</ExtLink></p>);
}

function status(a: CompareSide, b: CompareSide, aLast: string, bLast: string): { cls: string; text: string; } {
  if (a && b) return { cls: "both", text: "Both on record" };
  if (a) return { cls: "one", text: `Only ${aLast} on record` };
  if (b) return { cls: "one", text: `Only ${bLast} on record` };
  return { cls: "none", text: "Not on record" };
}

export function ComparePreview({ issues, races, initial }: { issues: Array<{ id: string; label: string; }>; races: CompareRace[]; initial: string; }) {
  const base = useId().replace(/:/g, "");
  const [raceId, setRaceId] = useState(initial);
  const race = races.find((row) => row.raceId === raceId) ?? races[0];
  const [aId, setA] = useState(race.people[0].id);
  const [bId, setB] = useState(race.people[1].id);
  const summary = useSummary(raceId);
  const [contact, setContact] = useState(false);
  const a = race.people.find((person) => person.id === aId) ?? race.people[0];
  const b = race.people.find((person) => person.id === bId && person.id !== a.id) ?? race.people.find((person) => person.id !== a.id)!;

  const rows = issues.map((issue) => ({ issue, a: race.stances[a.id]?.[issue.id] ?? null, b: race.stances[b.id]?.[issue.id] ?? null }));
  const both = rows.filter((row) => row.a && row.b).length;

  return (<div className="cp">
      <FilterBar className="cp-pick [@media(max-width:760px)]:flex-col [@media(max-width:760px)]:[align-items:stretch] [&_label]:[font-size:14px] [&_label]:[color:var(--text-muted)] [&_.field]:[min-width:220px] justify-start flex flex-wrap [align-items:flex-end] justify-center [gap:12px_16px] mb-[32px]">
        <FilterSelect label="Race" id={`${base}-race`} value={race.raceId} onChange={(value) => {
            const next = races.find((row) => row.raceId === value)!;
            setRaceId(next.raceId);
            setA(next.people[0].id);
            setB(next.people[1].id);
          }} options={races.map((row) => ({ value: row.raceId, label: row.title }))}/>
        <FilterSelect label="First candidate" id={`${base}-a`} value={a.id} onChange={setA} options={race.people.map((person) => ({ value: person.id, label: person.name, disabled: person.id === b.id }))} />
        <span className="cp-vs [@media(max-width:760px)]:[align-self:center] [@media(max-width:760px)]:[padding:0px] [font:700_18px/1_var(--sans)] pb-[14px] text-(--text)" aria-hidden="true">VS</span>
        <FilterSelect label="Second candidate" id={`${base}-b`} value={b.id} onChange={setB} options={race.people.map((person) => ({ value: person.id, label: person.name, disabled: person.id === a.id }))} />
      </FilterBar>

      <div className="cp-g [@media(max-width:1100px)]:[grid-template-columns:1fr_1fr] [@media(max-width:760px)]:gap-4 grid grid-cols-[200px_minmax(0,_1fr)_200px] gap-[28px] [align-items:start]" aria-live="polite">
        <Face person={a} />
        <div className="cp-box [@media(max-width:1100px)]:[grid-column:1_/_-1] [@media(max-width:1100px)]:[order:3] [@media(max-width:760px)]:[padding:4px_16px] rounded-card [background:var(--surface)] [border:1px_solid_var(--border)] [padding:8px_24px] [box-shadow:none]">
          <h3 className="sr">{a.name} and {b.name}, issue by issue</h3>
          <ul role="list">
            {rows.map((row) => {
              const chip = status(row.a, row.b, a.last, b.last);
              return (<li key={row.issue.id} className="cp-row [@media(max-width:760px)]:grid-cols-1 [@media(max-width:760px)]:[gap:10px] w-full max-w-[none] grid grid-cols-[minmax(0,_1fr)_180px_minmax(0,_1fr)] gap-[20px] [padding:18px_0] [border-top:1px_solid_var(--border)] [align-items:start]">
                  <div className="cp-i [&_h4]:[font:700_16px/1.3_var(--sans)] [order:2] text-center flex flex-col items-center gap-[8px]"><h4>{row.issue.label}</h4><span className={`cp-chip inline-flex items-center min-h-[22px] [padding:0_8px] rounded-[4px] [font:700_14px/1_var(--sans)] tracking-[0] ${chip.cls}`}>{chip.text}</span></div>
                  <div className="cp-a [@media(max-width:760px)]:[order:1] [order:1]"><Said who={a.last} side={row.a} /></div>
                  <div className="cp-b [@media(max-width:760px)]:[order:2] [order:3]"><Said who={b.last} side={row.b} /></div></li>);
            })}
          </ul>
          <p className="cp-sum text-center [padding:14px_0_10px] [border-top:1px_solid_var(--border)] text-(--text-muted) text-[16px] max-w-[none] [margin-inline:0]">Both on record on {both} of {rows.length} issues.</p>
        </div>
        <Face person={b} />
      </div>

      {summary ? (<div className="cp-ai mt-[24px] [padding:20px_24px] rounded-card [border:1px_solid_var(--border-strong)] [background:color-mix(in_srgb,_var(--surface-raised)_60%,_transparent)]">
          <p className="flex items-center gap-[8px] text-(--text-muted) text-[16px]"><Icon name="ask" size="sm" />From the AI comparison of this race’s records, checked against each cited source</p>
          <div className="cp-ai-g [&_li]:[font-size:16px] [&_ul]:grid [&_ul]:[gap:8px] [&_ul]:[margin-top:8px] grid [grid-template-columns:1fr_1fr] gap-[20px] mt-3">
            {summary.differ.length > 0 ? (<div><h4><span className="cp-chip inline-flex items-center min-h-[22px] [padding:0_8px] rounded-[4px] [font:700_14px/1_var(--sans)] tracking-[0] differ">Differ</span></h4><ul role="list">{summary.differ.slice(0, 3).map((claim) => (<li key={claim.text}>{claim.text}</li>))}</ul></div>) : null}
            {summary.agree.length > 0 ? (<div><h4><span className="cp-chip inline-flex items-center min-h-[22px] [padding:0_8px] rounded-[4px] [font:700_14px/1_var(--sans)] tracking-[0] agree">Agree</span></h4><ul role="list">{summary.agree.slice(0, 3).map((claim) => (<li key={claim.text}>{claim.text}</li>))}</ul></div>) : null}</div>
        </div>) : null}

      <div className="cp-act [@media(max-width:760px)]:[&_.ui-btn]:w-full justify-start flex flex-wrap justify-center gap-3 mt-[32px]">
        <FilterBar.Button variant="ghost" href={`/races/${race.raceId}/compare?a=${a.id}&b=${b.id}`}>Full comparison<Icon name="arrow" size="sm" /></FilterBar.Button>
        <FilterBar.Button variant="primary" type="button" aria-haspopup="dialog" onClick={() => setContact(true)}><Icon name="send" size="sm" />Contact a candidate</FilterBar.Button>
      </div>

      <Sheet title="Contact a candidate" open={contact} onClose={() => setContact(false)}>
        <div>
          <p>Reach them through their own websites:</p>
          <ul className="cp-sites [&_a]:[min-height:44px] [&_a]:inline-flex [&_a]:items-center [&_a]:[gap:6px] grid gap-[8px] mt-[10px]" role="list">{[a, b].map((person) => (<li key={person.id}>{person.site ? (<ExtLink href={person.site} icon>{person.name}</ExtLink>) : (<span>{person.name}: no website in our records.</span>)}</li>))}</ul></div></Sheet></div>);
}
