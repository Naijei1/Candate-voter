"use client";
import { useSummary } from "@/lib/compare/useSummary"; import { TextLink } from "@/components/ui/TextLink"; import { FilterBar, FilterSelect } from "@/components/page/FilterBar";
import { Sheet } from "@/components/ui"; import { useId, useState } from "react"; import { type CompareRace, type CompareSide, type HomePerson } from "@/lib/tv/view"; import { initials } from "@/lib/tv/nav";
import { ExtLink } from "@/components/tv/ExtLink"; import { Icon } from "@/components/ui/Icon";
function Face({ person }: { person: HomePerson; }) { return (<div className="text-center">
      <span className={`portrait grid place-items-center w-28 h-28 mx-auto my-4 rounded-ui overflow-hidden ${person.party}`}>{person.photo ? <img src={person.photo} alt="" loading="lazy" width={112} height={112} /> : <span className="ini">{initials(person.name)}</span>}</span>
      <p className="font-semibold"><TextLink href={person.href}>{person.name}</TextLink></p> <p className={`pt font-semibold ${person.party}`}> {person.partyTag}
        {person.won ? <span className="won">Won</span> : null}</p></div>); }
function Said({ who, side }: { who: string; side: CompareSide; }) { if (!side) return <p className="muted">No statement from {who} in our records.</p>;
  return (<p><span className="font-bold">{who}: </span>{side.text}.{" "}<ExtLink href={side.source.url}>Source</ExtLink></p>); }
function status(a: CompareSide, b: CompareSide, aLast: string, bLast: string) {
  if (a && b) return "Both on record";
  return a || b ? `Only ${a ? aLast : bLast} on record` : "Not on record";
}
export function ComparePreview({ issues, races, initial }: { issues: Array<{ id: string; label: string; }>; races: CompareRace[]; initial: string; }) { const base = useId().replace(/:/g, "");
  const [raceId, setRaceId] = useState(initial); const race = races.find((row) => row.raceId === raceId) ?? races[0]; const [aId, setA] = useState(race.people[0].id); const [bId, setB] = useState(race.people[1].id);
  const summary = useSummary(raceId); const [contact, setContact] = useState(false); const a = race.people.find((person) => person.id === aId) ?? race.people[0];
  const b = race.people.find((person) => person.id === bId && person.id !== a.id) ?? race.people.find((person) => person.id !== a.id)!;
  const rows = issues.map((issue) => ({ issue, a: race.stances[a.id]?.[issue.id] ?? null, b: race.stances[b.id]?.[issue.id] ?? null })); const both = rows.filter((row) => row.a && row.b).length; return (<div>
      <FilterBar className="compare-fields flex flex-wrap justify-center gap-3 mb-8"> <FilterSelect label="Race" id={`${base}-race`} value={race.raceId} onChange={(value) => {
            const next = races.find((row) => row.raceId === value)!; setRaceId(next.raceId); setA(next.people[0].id); setB(next.people[1].id);
          }} options={races.map((row) => ({ value: row.raceId, label: row.title }))}/>
        <FilterSelect label="First candidate" id={`${base}-a`} value={a.id} onChange={setA} options={race.people.map((person) => ({ value: person.id, label: person.name, disabled: person.id === b.id }))} />
        <span className="font-semibold pb-4" aria-hidden="true">VS</span>
        <FilterSelect label="Second candidate" id={`${base}-b`} value={b.id} onChange={setB} options={race.people.map((person) => ({ value: person.id, label: person.name, disabled: person.id === a.id }))} />
      </FilterBar> <div className="grid sm:grid-cols-2 gap-7" aria-live="polite"> <Face person={a} /> <div className="comparison card order-last sm:col-span-2">
          <h3 className="sr">{a.name} and {b.name}, issue by issue</h3> <ul role="list"> {rows.map((row) => { const chip = status(row.a, row.b, a.last, b.last);
              return (<li key={row.issue.id} className="grid md:grid-cols-3 gap-5 py-5">
                  <div className="text-center flex flex-col items-center gap-2"><h4>{row.issue.label}</h4><span className="ui-badge">{chip}</span></div>
                  <div><Said who={a.last} side={row.a} /></div> <div><Said who={b.last} side={row.b} /></div></li>); })} </ul>
          <p className="text-center p-3 muted">Both on record on {both} of {rows.length} issues.</p> </div> <Face person={b} /> </div> {summary && race.people.slice(0, 2).every(person => person === a || person === b) ? (<div className="mt-6 p-3 rounded-card">
          <p className="flex items-center gap-2 muted"><Icon name="ask" size="sm" />From the AI comparison of this race’s records, checked against each cited source</p> <div className="grid gap-5 mt-3">
            {(["differ", "agree"] as const).map(kind => summary[kind].length > 0 && <div key={kind}>
              <h4>{kind === "agree" ? "Agree" : "Differ"}</h4><ul className="ruled-l">{summary[kind].slice(0, 3).map(claim => <li key={claim.text}>{claim.text}</li>)}</ul>
            </div>)}</div>
        </div>) : null} <div className="flex flex-wrap justify-center gap-3 mt-8">
        <FilterBar.Button variant="ghost" href={`/races/${race.raceId}/compare?a=${a.id}&b=${b.id}`}>Full comparison<Icon name="arrow" size="sm" /></FilterBar.Button>
        <FilterBar.Button variant="primary" type="button" aria-haspopup="dialog" onClick={() => setContact(true)}><Icon name="send" size="sm" />Contact a candidate</FilterBar.Button> </div>
      <Sheet title="Contact a candidate" open={contact} onClose={() => setContact(false)}> <div> <p>Reach them through their own websites:</p>
          <ul className="grid gap-2 mt-2" role="list">{[a, b].map((person) => (<li key={person.id}>{person.site ? (<ExtLink href={person.site} icon>{person.name}</ExtLink>) : (<span>{person.name}: no website in our records.</span>)}</li>))}</ul></div></Sheet></div>); }
