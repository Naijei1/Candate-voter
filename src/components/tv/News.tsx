import { feedLean, type FeedItem } from "@/lib/view";
import { dayLabel, type NewsSource, StateNewsDirectory, usageLine } from "@/lib/model";
import { TextLink } from "@/components/ui";
import { SourceText } from "@/components/tv/SourceText";
import { Section, SourceFooter } from "@/components/layout";
function rating(item: NewsSource): string { return item.ratings.map((row) => (row.rater ? `${row.label} · ${row.rater}` : row.label)).join("; "); }
function SourceCard({ item }: { item: NewsSource }) { return (<li className={`grid gap-2 p-3 rounded-card card ${item.side}`}>
      <h4 className="font-semibold">{item.site ? <SourceText href={item.site}>{item.name}</SourceText> : item.name}</h4>
      <p className={`inline-flex items-center min-h-6 p-0 rounded-none font-semibold muted ${item.side}`}>{rating(item)}</p> <p>{item.beat}</p> <p className="muted">
        <span className={`inline-flex items-center min-h-6 p-3 mr-2 font-semibold ${item.feed ? "live" : ""}`}>{item.feed ? "Live headlines" : "Listed source"}</span>
        {usageLine(item)} </p> <p className="muted">Reuse terms: {item.rights.label}</p></li>); }
export function NewsSources({ directory }: { directory: StateNewsDirectory }) { return (
  <Section id="sources" title={directory.name + " news sources"} sub={`${directory.mix.liberal} liberal and ${directory.mix.conservative} conservative outlets.`}>
    {(["liberal", "conservative"] as const).map(side => <div key={side}>
      <h3 className="capitalize">{side}</h3><ul>{directory.sources.filter(item => item.side === side).map(item => <SourceCard key={item.id} item={item} />)}</ul>
    </div>)}
    <SourceFooter summary="Lean key">Ratings come from Media Bias/Fact Check (MBFC) and AllSides. “Perspective” uses the outlet’s stated mission.</SourceFooter>
  </Section>); }
export function NewsList({ items, big }: { items: FeedItem[]; big?: boolean; images?: boolean }) {
  return <ul className={big ? "grid gap-5 md:grid-cols-2" : "ruled-l"}>{items.map(item =>
    <li key={item.url}><span className="font-semibold">{item.title}</span><p className="muted">{item.source} · {dayLabel(item.date)} · {feedLean(item).label}</p>{item.races.length ? <p className="flex flex-wrap gap-3">{item.races.map((race) => <TextLink className="tap" key={race.raceId} href={`/races/${race.raceId}`}>See {race.short}</TextLink>)}</p> : null}</li>)}</ul>; }
