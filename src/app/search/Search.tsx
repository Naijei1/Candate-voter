import { PageShell } from "@/components/page/PageShell"; import { Button, Input, Chip, Icon } from "@/components/ui"; import { TextLink, NavigationLink as Link } from "@/components/ui/TextLink"; import { Fragment } from "react";
import { ExtLink } from "@/components/tv/ExtLink"; import { withBasePath } from "@/lib/base-path"; import { dayLabel } from "@/lib/format"; import { searchIndex, type IndexEntry } from "@/lib/tv/nav";
import { stateConfig } from "@/lib/states"; import { newsFeed, allRaces, siteIndex } from "@/lib/tv/view";
type PageProps = { searchParams: Promise<{ q?: string | string[] }> };
const KIND: Record<IndexEntry["g"], string> = { Pages: "Page", Races: "Race", Candidates: "Candidate", Committees: "Committee" };
function Marked({ text, query }: { text: string; query: string }) { const q = query.trim(); if (!q) return <>{text}</>; const parts = text.split(new RegExp(`(${q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`, "ig"));
  return <>{parts.map((part, index) => (index % 2 ? <mark key={index}>{part}</mark> : <Fragment key={index}>{part}</Fragment>))}</>; }
function Lead({ entry }: { entry: IndexEntry }) { if (entry.img !== undefined) { return <span className="face">{entry.img ? <img src={entry.img} alt="" width={48} height={48} loading="lazy" /> : null}</span>; }
  return (<span className="w-10 h-10 rounded-card grid place-items-center"><Icon name={entry.i ?? "info"} size="sm" /></span>); }
export default async function SearchPage({ searchParams }: PageProps) { const state = stateConfig(); const raw = (await searchParams).q; const query = (Array.isArray(raw) ? raw[0] : raw)?.trim().slice(0, 120) ?? ""; const rows = query ? searchIndex(siteIndex(), query, 12) : [];
  const words = query.toLowerCase().split(/\s+/).filter(Boolean); const news = query ? (await newsFeed()).filter((item) => words.every((word) => item.title.toLowerCase().includes(word))).slice(0, 4) : []; return (<PageShell title={query ? `Search: ${query}` : "Search"}> <form className="mt-8 grid md:grid-cols-2 items-center gap-3" role="search" action={withBasePath("/search")} method="get">
        <Input leadingIcon="search" hideLabel label="Search" id="s-q" name="q" defaultValue={query} autoComplete="off" placeholder="Name or district" maxLength={120} /> <Button variant="primary" type="submit">Search</Button> </form> {query ? (<>
          <p className="muted mt-4" aria-live="polite">{rows.length ? `${rows.length} ${rows.length === 1 ? "result" : "results"}` : ""}</p> {rows.length ? (<div className="flex flex-col rounded-none overflow-hidden">
              {rows.map((entry) => (<Link key={`${entry.g}-${entry.h}`} className="flex gap-4 items-center py-4" href={entry.h}> <Lead entry={entry} />
                  <span className="grow"><b><Marked text={entry.t} query={query} /></b><span className="block muted">{KIND[entry.g]}{entry.s ? `, ${entry.s}` : ""}</span></span> <Icon name="right" size="sm" /></Link>))}
            </div>) : (<div className="empty"><p className="empty-t">No results for “{query}”.</p><p>THE VOTE has U.S. Senate and House races. Try a name or “District 4”.</p></div>)} <p className="mt-4"><TextLink href={`/ask?q=${encodeURIComponent(query)}`}>Ask about “{query}”</TextLink></p>
          {news.length ? (<> <h2 className="sub-h">News that mentions “{query}”</h2> <ul> {news.map((item) => (<li className="flex gap-5 p-3 items-start" key={item.url}> <div className="min-w-0 flex-col items-start grid gap-4">
                      <ExtLink className="font-semibold no-underline" href={item.url}>{item.title}</ExtLink> <p className="flex flex-wrap gap-3 muted"><span>{item.source}</span><span>{dayLabel(item.date)}</span></p></div></li>))}</ul> </>) : null} </>) : (<>
          <section className={sSugClasses} aria-labelledby="s-cty"> <h2 id="s-cty" className="sub-h">Counties</h2> <ul className="flex flex-wrap gap-3 p-0 my-4" role="list" aria-labelledby="s-cty">
              {state.quickCounties.map((county) => (<li key={county}><Chip  href={`/ballot?county=${encodeURIComponent(county)}`}>{county}</Chip></li>))} <li><Chip href="/ballot">Another county<Icon name="right" size="sm" /></Chip></li></ul> </section>
          <section className={sSugClasses} aria-labelledby="s-rc"> <h2 id="s-rc" className="sub-h">Races</h2>
            <ul className="flex flex-wrap gap-3 p-0 my-4" role="list" aria-labelledby="s-rc">{allRaces(state).map((race) => (<li key={race.raceId}><Chip  href={`/races/${race.raceId}`}>{race.office === "senate" ? "U.S. Senate" : race.short}</Chip></li>))}</ul> </section>
          <p className="mt-4"><TextLink href="/ask">Or ask a question</TextLink></p> </>)}</PageShell>); }
const sSugClasses = "mt-8";
