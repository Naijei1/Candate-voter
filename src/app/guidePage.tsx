import { TextLink, NavigationLink as Link } from "@/components/ui/TextLink";
import { Section } from "@/components/page/Section";
import { pageMeta } from "@/lib/core/meta";
import { NextNote } from "@/components/ui/Guide";
import { stateConfig } from "@/lib/states";
import { allRaces, defaultPair, type RaceView } from "@/lib/tv/people";
import { PageShell } from "@/components/page/PageShell";
import { buttonClass, Button } from "@/components/ui";
import { ExtLink } from "@/components/tv/ExtLink";
import { DataTable } from "@/components/page/DataTable";
import film from "../../data/ky-hero-film.json";
import { HomeAffects } from "@/components/tv/home/HomeHero";
import { CountyGuide } from "@/components/tv/client/Guide";
import { FollowButton } from "@/components/tv/client/Follow";
import { Icon } from "@/components/ui/Icon";
import { RaceSection, ElectionNote, WhereToVote } from "@/components/tv/RaceCard";
import { stateMap } from "@/lib/geo/state-maps";
import { lastName } from "@/lib/tv/party";

function PollsPage() {
  const state = stateConfig();
  const races = allRaces(state);
  return (<PageShell nested className="polls-pg" title="Polls and Analysis"
      crumbs={[{ href: "/", label: "Home" }, { label: "Polls and Analysis" }]}
      lede={<>No qualifying polls for {state.name}’s {state.cycle} races.</>}>
      <p className="muted text-(--ink-2)">We list a poll only when its method is published. None has met that bar yet.</p>
      <Section headingId="h-pr" title="Race pages"><ul className="ruled-l">{races.map((race) => (<li key={race.raceId}><TextLink href={`/races/${race.raceId}`}>{race.title}</TextLink></li>))}</ul></Section></PageShell>);
}

const FIELDS = ["The official title and full text", "A plain-English summary", "What a yes vote and a no vote mean", "The official fiscal estimate", "Arguments for and against, from the official voter guide"];

function MeasuresPage() {
  const state = stateConfig();
  return (<PageShell title="Ballot measures" crumbs={[{ href: "/", label: "Home" }, { label: "Ballot measures" }]} lede={<>No {state.cycle} statewide ballot measure for {state.name} is in our records. The state election office has the official list.</>} >
      <p><ExtLink className={buttonClass({variant:"ghost",size:"sm"})} href={state.electionOffice.href} icon>{state.name} election office</ExtLink></p>
      <NextNote>Certified statewide measures, each with its own page.</NextNote>
      <Section headingId="h-mf" title="What each measure page will show"><ul className="ruled-l" role="list">{FIELDS.map((field) => (<li key={field}>{field}</li>))}</ul></Section>
      <Section headingId="h-jud" title="Judicial and school-board contests"><p>Not covered. We cover federal races only.</p></Section></PageShell>);
}

function VideosPage() {
  return (<PageShell title={<>Podcast &amp; Videos</>} lede={<>No episodes have been published yet. When they are, they will be listed here first. Until then, the <TextLink href="/news">News Feed</TextLink> has the latest statements and reporting.</>} >
      <NextNote>THE VOTE podcast and video updates.</NextNote>
      <Section headingId="h-film" title="Footage in our opening film">
        <p className="sec-sub">Public domain and Creative Commons clips, credited to their makers.</p>
        <DataTable rows={film} keyOf={clip => clip.sourceUrl} cols={[ { label: "Clip", rowHeader: true, render: clip => <ExtLink href={clip.sourceUrl} icon>{clip.title}</ExtLink> }, { label: "Made by", render: clip => clip.author }, { label: "License", render: clip => clip.license }, ]} /></Section></PageShell>);
}

function AffectsMePage() { return (<div className="page-root"><HomeAffects headingLevel={1} /></div>); }

function RaceSet({ race }: { race: RaceView }) {
  const pair = defaultPair(race);
  return (<RaceSection race={race}>
      <p className="flex flex-wrap gap-3 items-center mt-4">
        {pair ? (<Button variant="secondary" href={`/races/${race.raceId}/compare?a=${pair[0].id}&b=${pair[1].id}`}>Compare {lastName(pair[0].name)} and {lastName(pair[1].name)}</Button>) : null}
        <Link className="inline-flex items-center gap-[6px] min-h-[44px] font-semibold" href={`/races/${race.raceId}?tab=money`}><Icon name="money" size="sm" />Campaign money</Link>
        <FollowButton type="race" id={race.raceId} name={race.title} label="Follow race" /></p></RaceSection>);
}

function BallotPage() {
  const state = stateConfig();
  const map = stateMap(state.code);
  const races = allRaces(state);
  const sets = Object.fromEntries(races.map((race) => [race.office === "senate" ? "senate" : String(Number(race.district)), <RaceSet key={race.raceId} race={race} />]));
  return (<PageShell title="My races" >
      <CountyGuide viewBox={map.viewBox} stateName={state.name} quick={state.quickCounties} summary={<ElectionNote />} counties={map.counties.map(({ fips, name, d, districts, clerkUrl }) => ({ fips, name, d, districts, clerkUrl }))} sets={sets} />
      <p className="sec-sub pt-sub flex flex-wrap items-center [gap:4px_16px] page-f">U.S. Senate and House races only. <WhereToVote /></p></PageShell>);
}

const pages = {
  "polls": { title: "Polls and Analysis", View: PollsPage },
  "measures": { title: "Ballot measures", View: MeasuresPage },
  "videos": { title: "Podcast & Videos", View: VideosPage },
  "affects-me": { title: "Affects Me", View: AffectsMePage },
  "ballot": { title: "My races", View: BallotPage },
};

export function guidePage(slug: keyof typeof pages) {
  const { title, View } = pages[slug];
  return { metadata: pageMeta({ title, path: `/${slug}` }), View };
}
