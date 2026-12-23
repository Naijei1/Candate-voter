
import { feedLean, type FeedItem } from "@/lib/view";
import { type NewsSource, StateNewsDirectory, usageLine } from "@/lib/model";
import { ExtLink } from "@/components/tv/ExtLink";
import { Section, SourceFooter } from "@/components/layout";
function rating(item: NewsSource): string { return item.ratings.map((row) => (row.rater ? `${row.label} · ${row.rater}` : row.label)).join("; "); }
function SourceCard({ item }: { item: NewsSource }) { return (<li className={`grid gap-2 p-3 rounded-card card ${item.side}`}>
      <h4 className="font-semibold">{item.site ? <ExtLink href={item.site} icon>{item.name}</ExtLink> : item.name}</h4>
      <p className={`inline-flex items-center min-h-6 p-0 rounded-none font-semibold muted ${item.side}`}>{rating(item)}</p> <p>{item.beat}</p> <p className="muted">
        <span className={`inline-flex items-center min-h-6 p-3 mr-2 font-semibold ${item.feed ? "live" : ""}`}>{item.feed ? "Live headlines" : item.rights.kind === "commercial-prohibited" ? "Link only" : "Link out"}</span>
        {usageLine(item)} </p> <p className="muted">Reuse terms: {item.rights.label}{item.termsUrl ? (<>{" · "}<ExtLink className="text-link" href={item.termsUrl}>Read the terms</ExtLink></>) : null}</p></li>); }
export function NewsSources({ directory }: { directory: StateNewsDirectory }) { return (
  <Section id="sources" title={directory.name + " news sources"} sub={`${directory.mix.liberal} liberal and ${directory.mix.conservative} conservative outlets.`}>
    {(["liberal", "conservative"] as const).map(side => <div key={side}>
      <h3 className="capitalize">{side}</h3><ul>{directory.sources.filter(item => item.side === side).map(item => <SourceCard key={item.id} item={item} />)}</ul>
    </div>)}
    <SourceFooter summary="Lean key">Ratings come from Media Bias/Fact Check (MBFC) and AllSides. “Perspective” uses the outlet’s stated mission.</SourceFooter>
  </Section>); }
export function NewsList({ items, big }: { items: FeedItem[]; big?: boolean; images?: boolean }) {
  return <ul className={big ? "grid gap-5 md:grid-cols-2" : "ruled-l"}>{items.map(item =>
    <li key={item.url}><ExtLink href={item.url} icon>{item.title}</ExtLink><p className="muted">{item.source} · {feedLean(item).label}</p></li>)}</ul>; }
