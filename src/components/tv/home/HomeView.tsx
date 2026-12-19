import { ElectionClock } from "@/components/tv/client/home/ElectionClock";
import { preload } from "react-dom";
import { smallHeroPoster, heroPosterSet } from "@/lib/client";
import { Button } from "@/components/ui"; import { RESULTS_VISIBLE, heroTelemetry, filingUpdates, zipRaceIndex, racesToWatch, type WatchCard, compareRaces, electionMapData, feedLean, newsFeed } from "@/lib/view";
 import { stateConfig, dayLabel } from "@/lib/model";
import { HeroFilm, ElectionMap } from "@/components/tv/client/home/ElectionMap"; import { ElectionStatus } from "@/components/tv/RaceCard";
import { TextLink, NavigationLink as Link } from "@/components/ui"; import { ZipFinder } from "@/components/tv/client/home/Locate"; import { section } from "@/lib/model";
import { AskChat } from "@/components/chat"; import { ComparePreview } from "@/components/tv/client/home/ComparePreview";
import { ExtLink } from "@/components/tv/ExtLink"; import { stateRows } from "@/components/tv/StateExplorer"; import {stateRegions} from "@/lib/geo"; import { type ReactNode } from "react";
export function HomeHero() {
  preload(smallHeroPoster, { as: "image", imageSrcSet: heroPosterSet, imageSizes: "100vw", fetchPriority: "high" });
  const state = stateConfig();
  const metrics = heroTelemetry();
  const states = metrics.find(item => item.label === "States");
  const latest = metrics.find(item => item.label === "Latest filing");
  return <>
    <section className="hero text-center px-5" id="hero">
      <HeroFilm targetId="hero" />
      <div className="wrap">
        <p className="eyebrow">Senate &amp; House{states && ` · all ${states.value} states`}</p>
        <h1 className="display-hero" translate="no">THE VOTE</h1>
        <p className="lede mx-auto">Explore Senate and House races in all 50 states. Find {state.name}’s full ballot guide{RESULTS_VISIBLE && `, including ${state.cycle} winners`}.</p>
        <div className="flex flex-wrap justify-center gap-3 mt-7">
          <Button href="#start-here" variant="primary" size="lg" trailingIcon="arrow">Find my races</Button>
          <Button href={section("ask").href} variant="secondary" size="lg">Ask about a candidate</Button>
        </div>
        <ElectionClock cycle={Number(state.cycle)} certified={RESULTS_VISIBLE} />
        <ul className="telemetry" role="list">
          {metrics.map(({ label, value }) => <li key={label}>
            <b>{value}</b> {label === "States" || label === "Latest filing" ? label : `${state.name} ${label}`}
          </li>)}
        </ul>
        {latest && <small className="ui-badge mt-3">Data as of {latest.value}</small>}
      </div>
    </section>
    <div className="wrap py-4"><ElectionStatus where /></div>
  </>;
}

export function HomeAffects({ headingLevel = 2 }: { headingLevel?: 1 | 2 }) { const state = stateConfig(), Heading = headingLevel === 1 ? "h1" : "h2";
  return <section className="wrap grid gap-8 md:grid-cols-2 py-14" id="affects">
    <div className="space-y-4"><Heading>What affects you</Heading><ZipFinder cycle={state.cycle} races={zipRaceIndex(state)} id="aff-zip" /><TextLink href="/ballot">Or pick your county</TextLink></div>
    <div className="card space-y-4"><p className="eyebrow">Recent filings</p>{filingUpdates().map(row => <p key={row.kind}><TextLink href={row.href}>{row.text}</TextLink> {row.date}</p>)}
    <Button href="/account">My watchlist</Button></div></section>; }
export const SAMPLE_QUESTIONS = [ "How much has each Senate candidate raised?", "Who won the 6th District?", "Where does Zach Dembo stand on health care costs?", "Who ran in the 4th District?", "Who gives to Andy Barr’s campaign?", "What did Comer and Williams say about data centers?", ];
export function HomeAsk() { const state = stateConfig(); return (<section className="py-14 bg-band" id="ask" aria-labelledby="h-ask"> <div className="wrap">
        <SectionLead id="h-ask" title="Ask about any candidate" more={{ href: section("ask").href, label: "Open the AI Tool" }}>Learn who they are, how they differ, and where they find middle ground.</SectionLead>
        <AskChat compact prompts={SAMPLE_QUESTIONS} cycle={state.cycle} state={state.code} /> </div></section>); }
export function WatchCardView({ card }: { card: WatchCard }) { return <li className="card space-y-3"><h3><Link href={`/races/${card.raceId}`}>{card.title}</Link></h3>
    {card.pair.map(person => <p key={person.name}>{person.name} <span className="muted">{person.partyTag}{person.won && " · Won"}</span></p>)} <p className="muted">{card.reason}</p></li>; }
export function HomeRaces() { const cards = racesToWatch().slice(0, 3); return (<section className="py-14" id="races" aria-labelledby="h-races"> <div className="wrap">
        <SectionLead id="h-races" title="Races to watch" more={{ href: section("races").href, label: "All races" }}>Open seats first, then the races with the most money.</SectionLead>
        <ul className="grid gap-5 md:grid-cols-3" role="list">{cards.map((card) => (<WatchCardView key={card.raceId} card={card} />))}</ul></div></section>); }
export function HomeCompare({ lead = true }: { lead?: boolean }) { const state = stateConfig(); const data = compareRaces(state);
  const initial = data.races.find((race) => race.raceId === `${state.cycle}-house-${state.code}-01`)?.raceId ?? data.races[0]?.raceId ?? ""; if (data.races.length === 0) return null;
  return (<section className="py-14 bg-band" id="compare" aria-labelledby="h-compare"> <div className="wrap">
        {lead ? (<SectionLead id="h-compare" title="Compare two candidates" more={{ href: section("compare").href, label: "Compare any two" }}>What each candidate said on the same five issues, side by side, with the source for every line.</SectionLead>) : (<h2 id="h-compare" className="sr">Compare two candidates</h2>)}
        <ComparePreview issues={data.issues} races={data.races} initial={initial} /></div></section>); }
export async function HomeNews() { const items = (await newsFeed()).slice(0,3); return <section id="news" className="wrap py-14"><SectionLead id="h-news" title="News" more={{href:"/news", label:"All headlines"}} />
    <div className="grid gap-5 md:grid-cols-3">{items.map(item => <article key={item.url} className="card space-y-3">
      <h3><ExtLink href={item.url}>{item.title}</ExtLink></h3><p className="muted">{item.source} · {dayLabel(item.date)} · {feedLean(item).label}</p></article>)}</div>
    {!items.length && <p>No headlines in our records.</p>}</section>; }
export function HomeMap() { const state = stateConfig(); const states = stateRows();
  return (<section className="py-14" id="start-here" aria-labelledby="h-map"> <div className="wrap" id="map">
        <SectionLead id="h-map" title="Start here">Enter your ZIP code, or pick any state on the map.</SectionLead> <ZipFinder cycle={state.cycle} races={zipRaceIndex(state)} />
        <ElectionMap data={electionMapData(state)} states={states} usMap={stateRegions()} /></div></section>); }
export function SectionLead({ id, title, children, more, }: { id: string; title: string; children?: ReactNode; more?: { href: string; label: string }; }) {
  return <div className="flex flex-wrap justify-between items-center gap-4 mb-6"><div><h2 id={id}>{title}</h2>{children && <p className="muted mt-2">{children}</p>}</div>
    {more && <TextLink href={more.href}>{more.label}</TextLink>}</div>; }
