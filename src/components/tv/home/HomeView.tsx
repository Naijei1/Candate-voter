import copy from "../../../../data/copy.json";
import { SectionLead } from "@/components/blocks";
import { preload } from "react-dom";
import { heroPoster, heroPosterSet } from "@/lib/client";
import { Button, TextLink, NavigationLink as Link } from "@/components/ui";
import { zipRaceIndex, electionMapData, type WatchCard } from "@/lib/view";
import { CYCLE, stateConfig, section } from "@/lib/model";
import { nationalQuestions, nationalTelemetry } from "@/lib/national";
import { HeroFilm, ElectionMap } from "@/components/tv/client/home/ElectionMap";
import { stateRows, StatePick } from "@/components/tv/RaceCard";
import { WhereToVote } from "@/components/layout";
import { ZipFinder } from "@/components/tv/client/ZipFinder";
import { AskChat } from "@/components/chat";
import { SenateRaces, StateDirectory } from "@/components/tv/NationalRaces";
import { stateRegions } from "@/lib/geo";

export function HomeHero() {
  preload(heroPoster, { as: "image", imageSrcSet: heroPosterSet, imageSizes: "100vw", fetchPriority: "high" });
  const metrics = nationalTelemetry();
  return <>
    <section className="hero" id="hero">
      <HeroFilm targetId="hero" />
      <div className="wrap">
        <h1 className="display-hero" translate="no">THE VOTE</h1>
        <p className="lede hero-lede mx-auto">See who represents you and who filed to run for Congress in all 50 states.</p>
        <div className="hero-cta">
          <Button href="#start-here" variant="primary" size="lg" trailingIcon="arrow">Find my races</Button>
          <Button href={section("ask").href} variant="secondary" size="lg">Ask about a candidate</Button>
        </div>
        <ul className="telemetry" role="list">
          {metrics.map(({ label, value }) => <li key={label}>
            <b>{value}</b> {label}
          </li>)}
        </ul>
      </div>
    </section>
    <div className="wrap py-4"><WhereToVote /></div>
  </>;
}

export function HomeAffects({ headingLevel = 2 }: { headingLevel?: 1 | 2 }) {
  const Heading = headingLevel === 1 ? "h1" : "h2";
  return <section className="home-sec" id="affects"><div className="wrap grid gap-8 md:grid-cols-2">
    <div className="space-y-4"><Heading>What affects you</Heading><p className="muted">Enter your ZIP to see your federal races.</p><ZipFinder cycle={CYCLE} races={zipRaceIndex(stateConfig("KY"))} id="aff-zip" /></div>
    <div className="card space-y-4">
      <div className="flex flex-wrap gap-3"><Button href="/account" variant="secondary">My watchlist</Button><Button href="/affects-me">Affects Me</Button><Button href="/states" variant="secondary">Pick your state</Button></div>
    </div></div></section>;
}
export const SAMPLE_QUESTIONS = copy.sampleQuestions;
export function HomeAsk() {
  return (<section className="home-sec bg-band" id="ask" aria-labelledby="h-ask"> <div className="wrap">
    <SectionLead id="h-ask" title="Ask about any candidate" more={{ href: section("ask").href, label: "Open the AI Tool" }}>Who they are, where they differ, and where they agree.</SectionLead>
    <AskChat compact prompts={nationalQuestions()} cycle={CYCLE} /> </div></section>);
}
export function WatchCardView({ card }: { card: WatchCard }) { return <li className="card flex flex-col gap-3 home-card"><h3><Link className="no-underline home-card-t" href={`/races/${card.raceId}`}>{card.title}</Link></h3>
    {card.pair.map(person => <p key={person.name} className="flex flex-wrap items-center gap-2"><b>{person.name}</b><span className="muted">{person.partyTag}</span></p>)} <p className="muted sm mt-auto">{card.reason}</p><TextLink href={`/races/${card.raceId}`}>See candidates</TextLink></li>; }
export function HomeRaces() {
  return (<section className="home-sec bg-band" id="races" aria-labelledby="h-races"> <div className="wrap">
    <SectionLead id="h-races" title="Races to watch" more={{ href: section("races").href, label: "All races" }}>Every U.S. Senate seat on the 2026 ballot. Pick a state for its House races.</SectionLead>
    <SenateRaces /></div></section>);
}
export function HomeCompare({ lead = true }: { lead?: boolean }) {
  return (<section className={lead ? "home-sec" : "mt-6"} id="compare" aria-labelledby="h-compare"> <div className="wrap">
    {lead ? (<SectionLead id="h-compare" title="Compare two candidates" more={{ href: section("compare").href, label: "Compare any two" }}>Pick a state to see everyone who filed in each race.</SectionLead>) : (<h2 id="h-compare" className="sr">Compare two candidates</h2>)}
    <StatePick to="races" id="state-pick-home-compare" /></div></section>);
}
export function HomeNews() {
  return <section id="news" className="home-sec bg-band" aria-labelledby="h-news"><div className="wrap">
    <SectionLead id="h-news" title="News" more={{ href: "/news", label: "All headlines" }}>Pick a state to see its news sites.</SectionLead>
    <StatePick to="news" label="News sources in a state" id="state-pick-home-news" />
    <StateDirectory to="news" />
  </div></section>;
}
export function HomeMap() {
  const state = stateConfig("KY");
  const states = stateRows();
  return (<section className="home-sec" id="start-here" aria-labelledby="h-map"> <div className="wrap" id="map">
    <SectionLead id="h-map" title="Find your races">Enter your ZIP, or tap a state to see who’s running.</SectionLead>
    <ElectionMap races={zipRaceIndex(state)} data={electionMapData(state)} states={states} usMap={stateRegions()} /></div></section>);
}
