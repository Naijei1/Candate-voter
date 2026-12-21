"use client";
import { RaceReport } from "@/components/tv/client/RaceReport";
import { Button, Portrait, TextLink, Sheet, Icon } from "@/components/ui";
import { SelectMenu } from "@/components/select-menu";
import { useId, useState } from "react";
import type { CompareRace, CompareSide, HomePerson } from "@/lib/view";
import { initials } from "@/lib/client";
import { ExtLink } from "@/components/tv/ExtLink";

function Face({ person }: { person: HomePerson }) {
  return <div className="cmp-face"><span className={`portrait grid place-items-center w-16 h-16 rounded-ui overflow-hidden ${person.party}`}>{person.photo ? <Portrait src={person.photo} alt="" width={64} /> : <span className="ini">{initials(person.name)}</span>}</span>
    <div className="min-w-0"><p className="font-semibold"><TextLink href={person.href}>{person.name}</TextLink></p><p className={`pt sm font-semibold ${person.party}`}>{person.partyTag}{person.won ? <span className="won">Won</span> : null}</p></div></div>;
}
function Said({ who, side }: { who: string; side: CompareSide }) {
  return <div className="cmp-said"><span className="cmp-who">{who}</span>{side ? <p>{side.text}. <ExtLink href={side.source.url}>Source</ExtLink></p> : <p className="cmp-none">No statement from {who} in our records.</p>}</div>;
}
function status(a: CompareSide, b: CompareSide, aLast: string, bLast: string) {
  if (a && b) return "Both on record";
  return a || b ? `Only ${a ? aLast : bLast} on record` : "Not on record";
}
export function ComparePreview({ issues, races, initial }: { issues: Array<{ id: string; label: string }>; races: CompareRace[]; initial: string }) {
  const base = useId().replace(/:/g, "");
  const [raceId, setRaceId] = useState(initial);
  const race = races.find(row => row.raceId === raceId) ?? races[0];
  const [aId, setA] = useState(race.people[0].id);
  const [bId, setB] = useState(race.people[1].id);
  const [contact, setContact] = useState(false);
  const a = race.people.find(person => person.id === aId) ?? race.people[0];
  const b = race.people.find(person => person.id === bId && person.id !== a.id) ?? race.people.find(person => person.id !== a.id)!;
  const rows = issues.map(issue => ({ issue, a: race.stances[a.id]?.[issue.id] ?? null, b: race.stances[b.id]?.[issue.id] ?? null }));
  const both = rows.filter(row => row.a && row.b).length;
  return <div>
    <div className="compare-fields mb-8">
      <SelectMenu label="Race" id={`${base}-race`} value={race.raceId} onChange={value => {
        const next = races.find(row => row.raceId === value)!; setRaceId(next.raceId); setA(next.people[0].id); setB(next.people[1].id);
      }} options={races.map(row => ({ value: row.raceId, label: row.title }))} />
      <SelectMenu label="First candidate" id={`${base}-a`} value={a.id} onChange={setA} options={race.people.map(p => ({ value: p.id, label: p.name, hint: p.won ? `${p.partyTag} · Won` : p.partyTag, tone: `pt ${p.party}`, disabled: p.id === b.id }))} />
      <span className="vs font-semibold sm:pb-3" aria-hidden="true">VS</span>
      <SelectMenu label="Second candidate" id={`${base}-b`} value={b.id} onChange={setB} options={race.people.map(p => ({ value: p.id, label: p.name, hint: p.won ? `${p.partyTag} · Won` : p.partyTag, tone: `pt ${p.party}`, disabled: p.id === a.id }))} />
    </div>
    <div key={[raceId, a.id, b.id].join(":")} className="pane-in" aria-live="polite">
      <div className="comparison card cmp">
        <h3 className="sr">{a.name} and {b.name}, issue by issue</h3>
        <div className="cmp-head"><span className="cmp-corner">Issue</span><Face person={a} /><Face person={b} /></div>
        <ul role="list">{rows.map(row => <li key={row.issue.id} className="cmp-row">
          <div className="cmp-issue"><h4>{row.issue.label}</h4><span className="ui-badge">{status(row.a, row.b, a.last, b.last)}</span></div>
          <Said who={a.last} side={row.a} /><Said who={b.last} side={row.b} /></li>)}</ul>
        <p className="cmp-sum">Both on record on {both} of {rows.length} issues.</p>
      </div>
      {race.people.slice(0, 2).every(person => person === a || person === b) && <div className="cmp-report"><RaceReport raceId={raceId} compareHref={null} /></div>}
    </div>
    <div className="flex flex-wrap justify-center gap-3 mt-8">
      <Button variant="ghost" href={`/races/${race.raceId}/compare?a=${a.id}&b=${b.id}`}>Full comparison<Icon name="arrow" size="sm" /></Button>
      <Button variant="primary" type="button" aria-haspopup="dialog" onClick={() => setContact(true)}><Icon name="send" size="sm" />Contact a candidate</Button>
    </div>
    <Sheet title="Contact a candidate" open={contact} onClose={() => setContact(false)}>
      <div>
        <p>Reach them through their own websites:</p>
        <ul className="grid gap-2 mt-2" role="list">{[a, b].map(person => <li key={person.id}>{person.site ? <ExtLink href={person.site} icon>{person.name}</ExtLink> : <span>{person.name}: no website in our records.</span>}</li>)}</ul>
      </div>
    </Sheet>
  </div>;
}
