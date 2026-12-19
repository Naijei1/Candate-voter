import { Button, Icon, TextLink, NavigationLink as Link, NextNote } from "@/components/ui"; import { Section, PageShell, DataTable } from "@/components/layout";
import { pageMeta, lastName, stateConfig } from "@/lib/model";   import { allRaces, defaultPair, type RaceView } from "@/lib/view";
import { ExtLink } from "@/components/tv/ExtLink"; import film from "../../data/ky-hero-film.json"; import { HomeAffects } from "@/components/tv/home/HomeView";
import { CountyGuide } from "@/components/tv/client/CountyGuide"; import { FollowButton } from "@/components/tv/client/Follow"; import { RaceSection, ElectionNote, WhereToVote } from "@/components/tv/RaceCard";
import { stateMap } from "@/lib/geo";
function VideosPage() { return (<PageShell title={<>Podcast &amp; Videos</>} lede={<>No episodes have been published yet. When they are, they will be listed here first. Until then, the <TextLink href="/news">News Feed</TextLink> has the latest statements and reporting.</>} >
      <NextNote>THE VOTE podcast and video updates.</NextNote> <Section headingId="h-film" title="Footage in our opening film"> <p className="sec-sub">Public domain and Creative Commons clips, credited to their makers.</p>
        <DataTable rows={film} keyOf={clip => clip.sourceUrl} cols={[ { label: "Clip", rowHeader: true, render: clip => <ExtLink href={clip.sourceUrl} icon>{clip.title}</ExtLink> }, { label: "Made by", render: clip => clip.author }, { label: "License", render: clip => clip.license }, ]} /></Section></PageShell>); }
function AffectsMePage() { return (<div className="page-root"><HomeAffects headingLevel={1} /></div>); }
function RaceSet({ race }: { race: RaceView }) { const pair = defaultPair(race); return (<RaceSection race={race}> <p className="flex flex-wrap gap-3 items-center mt-4">
        {pair ? (<Button variant="secondary" href={`/races/${race.raceId}/compare?a=${pair[0].id}&b=${pair[1].id}`}>Compare {lastName(pair[0].name)} and {lastName(pair[1].name)}</Button>) : null}
        <Link className="inline-flex items-center gap-2 min-h-11 font-semibold" href={`/races/${race.raceId}?tab=money`}><Icon name="money" size="sm" />Campaign money</Link> <FollowButton type="race" id={race.raceId} name={race.title} label="Follow race" /></p></RaceSection>); }
function BallotPage() { const state = stateConfig(); const map = stateMap(state.code); const races = allRaces(state); const sets = Object.fromEntries(races.map((race) => [race.office === "senate" ? "senate" : String(Number(race.district)), <RaceSet key={race.raceId} race={race} />]));
  return (<PageShell title="My races" > <CountyGuide viewBox={map.viewBox} stateName={state.name} quick={state.quickCounties} summary={<ElectionNote />} counties={map.counties.map(({ fips, name, d, x, y, districts, clerkUrl }) => ({ fips, name, d, x, y, districts, clerkUrl }))} sets={sets} />
      <p className="sec-sub flex flex-wrap items-center gap-3 page-f">U.S. Senate and House races only. <WhereToVote /></p></PageShell>); }
const pages = {
  "videos": { title: "Podcast & Videos", View: VideosPage }, "affects-me": { title: "Affects Me", View: AffectsMePage }, "ballot": { title: "My races", View: BallotPage }, };
export function guidePage(slug: keyof typeof pages) { const { title, View } = pages[slug]; return { metadata: pageMeta({ title, path: `/${slug}` }), View }; }
