import copy from "../../../../data/copy.json";
import { SectionLead } from "@/components/blocks";
import { preload } from "react-dom";
import { heroPoster, heroPosterSet } from "@/lib/client";
import { Button, TextLink, NavigationLink as Link } from "@/components/ui"; import { RESULTS_VISIBLE, heroTelemetry, filingUpdates, zipRaceIndex, racesToWatch, type WatchCard, compareRaces, electionMapData, newsFeed } from "@/lib/view";
import { stateConfig, section } from "@/lib/model";
import { HeroFilm, ElectionMap, MotionGroup } from "@/components/tv/client/home/ElectionMap"; import { ElectionStatus, stateRows } from "@/components/tv/RaceCard";
import { ZipFinder } from "@/components/tv/client/ZipFinder";
import { AskChat } from "@/components/chat"; import { ComparePreview } from "@/components/tv/client/home/ComparePreview";
import { NewsBelt, BigCard, SmallCard } from "@/components/tv/home/NewsBelt";
import {stateRegions} from "@/lib/geo";
export function HomeHero() {
  preload(heroPoster, { as: "image", imageSrcSet: heroPosterSet, imageSizes: "100vw", fetchPriority: "high" });
  const state = stateConfig();
  const metrics = heroTelemetry();
  return <>
    <section className="hero" id="hero">
      <HeroFilm targetId="hero" />
      <div className="wrap">
        <h1 className="display-hero" translate="no">THE VOTE</h1>
        <p className="lede hero-lede mx-auto">Know who’s on your ballot. Records, positions, and money for every U.S. Senate and House candidate in {state.name}{RESULTS_VISIBLE && `, plus ${state.cycle} winners`}, with a source on every line.</p>
        <div className="hero-cta">
          <Button href="#start-here" variant="primary" size="lg" trailingIcon="arrow">Find my races</Button>
          <Button href={section("ask").href} variant="secondary" size="lg">Ask about a candidate</Button>
        </div>
        <ul className="telemetry" role="list">
          {metrics.map(({ label, value }) => <li key={label}>
            <b>{value}</b> {label === "States" || label === "Latest filing" ? label : `${state.name} ${label}`}
          </li>)}
        </ul>
      </div>
    </section>
    <div className="wrap py-4"><ElectionStatus where /></div>
  </>;
}

export function HomeAffects({ headingLevel = 2 }: { headingLevel?: 1 | 2 }) { const state = stateConfig(), Heading = headingLevel === 1 ? "h1" : "h2";
  return <section className="home-sec" id="affects"><div className="wrap grid gap-8 md:grid-cols-2">
    <div className="space-y-4"><Heading>What affects you</Heading><p className="muted">Save your ZIP to see only your ballot.</p><ZipFinder cycle={state.cycle} races={zipRaceIndex(state)} id="aff-zip" /></div>
    <div className="card space-y-4"><p className="eyebrow">Recent filings</p>{filingUpdates().map(row => <p key={row.kind} className="flex flex-wrap justify-between gap-2"><TextLink href={row.href}>{row.text}</TextLink><span className="muted sm num">{row.date}</span></p>)}
    <div className="flex flex-wrap gap-3"><Button href="/account" variant="secondary">My watchlist</Button><Button href="/ballot">My ballot</Button></div></div></div></section>; }
export const SAMPLE_QUESTIONS = copy.sampleQuestions;
export function HomeAsk() { const state = stateConfig(); return (<section className="home-sec bg-band" id="ask" aria-labelledby="h-ask"> <div className="wrap">
        <SectionLead id="h-ask" title="Ask about any candidate" more={{ href: section("ask").href, label: "Open the AI Tool" }}>Who they are, where they differ, and where they agree.</SectionLead>
        <AskChat compact prompts={SAMPLE_QUESTIONS} cycle={state.cycle} state={state.code} /> </div></section>); }
export function WatchCardView({ card }: { card: WatchCard }) { return <li className="card flex flex-col gap-3 home-card"><h3><Link className="no-underline home-card-t" href={`/races/${card.raceId}`}>{card.title}</Link></h3>
    {card.pair.map(person => <p key={person.name} className="flex flex-wrap items-center gap-2"><b>{person.name}</b><span className="muted">{person.partyTag}</span>{person.won && <span className="won">Won</span>}</p>)} <p className="muted sm mt-auto">{card.reason}</p><TextLink href={`/races/${card.raceId}`}>See candidates</TextLink></li>; }
export function HomeRaces() { const cards = racesToWatch().slice(0, 3); return (<section className="home-sec bg-band" id="races" aria-labelledby="h-races"> <div className="wrap">
        <SectionLead id="h-races" title="Races to watch" more={{ href: section("races").href, label: "All races" }}>Open seats first, then the races with the most money raised.</SectionLead>
        <ul className="grid gap-5 md:grid-cols-3" role="list">{cards.map((card) => (<WatchCardView key={card.raceId} card={card} />))}</ul></div></section>); }
export function HomeCompare({ lead = true }: { lead?: boolean }) { const state = stateConfig(); const data = compareRaces(state);
  const initial = data.races.find((race) => race.raceId === `${state.cycle}-house-${state.code}-01`)?.raceId ?? data.races[0]?.raceId ?? ""; if (data.races.length === 0) return null;
  return (<section className={lead ? "home-sec" : "mt-6"} id="compare" aria-labelledby="h-compare"> <div className="wrap">
        {lead ? (<SectionLead id="h-compare" title="Compare two candidates" more={{ href: section("compare").href, label: "Compare any two" }}>Five issues, two candidates, side by side, with a source on every line.</SectionLead>) : (<h2 id="h-compare" className="sr">Compare two candidates</h2>)}
        <ComparePreview issues={data.issues} races={data.races} initial={initial} /></div></section>); }
export async function HomeNews() { const items = await newsFeed(); const top = items.slice(0, 10); const rest = items.slice(10, 20); const low = rest.length >= 4 ? rest : [...items].reverse().slice(0, 10);
  return <section id="news" className="home-sec bg-band" aria-labelledby="h-news"><div className="wrap"><SectionLead id="h-news" title="News" more={{ href: "/news", label: "All headlines" }}>Statements from the candidates’ offices and reporting on the races. Each card opens the original.</SectionLead></div>
    {items.length ? <MotionGroup className="nb"><NewsBelt items={top} dir="l" label="Latest headlines" render={item => <BigCard item={item} />} /><NewsBelt items={low} dir="r" label="More headlines" render={item => <SmallCard item={item} />} /></MotionGroup>
      : <div className="wrap"><p className="muted">No headlines in our records.</p></div>}</section>; }
export function HomeMap() { const state = stateConfig(); const states = stateRows();
  return (<section className="home-sec" id="start-here" aria-labelledby="h-map"> <div className="wrap" id="map">
        <SectionLead id="h-map" title="Find your races">Enter your ZIP, or tap a state to see who’s running.</SectionLead>
        <ElectionMap races={zipRaceIndex(state)} data={electionMapData(state)} states={states} usMap={stateRegions()} /></div></section>); }
