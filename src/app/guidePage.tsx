import { TextLink, NextNote } from "@/components/ui"; import { Section, PageShell, DataTable } from "@/components/layout";
import { pageMeta, CYCLE, stateConfig } from "@/lib/model"; import { zipRaceIndex } from "@/lib/view";
import { SourceText } from "@/components/tv/SourceText"; import film from "../../data/ky-hero-film.json"; import { AffectsView } from "./affects-me/AffectsView";
import { StateMap } from "@/components/tv/NationalRaces"; import { ZipFinder } from "@/components/tv/client/ZipFinder";
function VideosPage() { return (<PageShell title={<>Podcast &amp; Videos</>} lede={<>No episodes have been published yet. When they are, they will be listed here first. Until then, the <TextLink href="/news">News Feed</TextLink> has the latest statements and reporting.</>} >
      <NextNote>THE VOTE podcast and video updates.</NextNote> <Section headingId="h-film" title="Footage in our opening film"> <p className="sec-sub">Pexels License clips, credited to their makers.</p>
        <DataTable rows={film} keyOf={clip => clip.sourceUrl} cols={[ { label: "Clip", rowHeader: true, render: clip => <SourceText href={clip.sourceUrl}>{clip.title}</SourceText> }, { label: "Made by", render: clip => clip.author }, { label: "License", render: clip => clip.license }, ]} /></Section></PageShell>); }
function AffectsMePage() { return <AffectsView />; }
function BallotPage() { return (<PageShell title="My races" lede="Enter your ZIP or pick a state to see federal races."> <ZipFinder cycle={CYCLE} races={zipRaceIndex(stateConfig("KY"))} id="my-zip" /> <StateMap id="state-pick-ballot" label="Races by state" to={["races"]} compact /></PageShell>); }
const pages = {
  "videos": { title: "Podcast & Videos", View: VideosPage }, "affects-me": { title: "Affects Me", View: AffectsMePage }, "ballot": { title: "My races", View: BallotPage }, };
export function guidePage(slug: keyof typeof pages) { const { title, View } = pages[slug]; return { metadata: pageMeta({ title, path: `/${slug}` }), View }; }
