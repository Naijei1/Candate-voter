import { PageShell } from "@/components/layout";
import { Portrait, Icon, TextLink, NavigationLink as Link } from "@/components/ui";
import { Marked } from "@/components/search/SearchResults";
import { SearchBox } from "@/components/search/SearchBox";
import { firstParam, searchIndex, type IndexEntry, dayLabel, initials } from "@/lib/model";
import { newsFeed } from "@/lib/view";
import { fullIndex } from "@/lib/search/siteIndex";
import { SenateRaces, StateDirectory } from "@/components/tv/NationalRaces";

type PageProps = { searchParams: Promise<{ q?: string | string[] }> };
const KIND: Record<IndexEntry["g"], string> = { Pages: "Page", Races: "Race", Candidates: "Candidate", Committees: "Committee", Officials: "Official" };
function kindLabel(entry: IndexEntry): string {
  if (entry.g === "Pages" && entry.h.startsWith("/states/")) return "State page";
  return KIND[entry.g];
}

function Lead({ entry }: { entry: IndexEntry }) {
  if (entry.img !== undefined) {
    return <span className="face">{entry.img ? <Portrait src={entry.img} alt="" width={48} /> : <span className="ini" aria-hidden="true">{initials(entry.t)}</span>}</span>;
  }
  return (
    <span className="w-10 h-10 rounded-card grid place-items-center">
      <Icon name={entry.i ?? "info"} size="sm" />
    </span>
  );
}

export default async function SearchPage({ searchParams }: PageProps) {
  const query = firstParam((await searchParams).q)?.trim().slice(0, 120) ?? "";
  const rows = query ? searchIndex(fullIndex(), query, 30) : [];
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const news = query ? (await newsFeed({ visible: false })).filter((item) => words.every((word) => item.title.toLowerCase().includes(word))).slice(0, 4) : [];
  return (
    <PageShell title={query ? `Search: ${query}` : "Search"}>
      <SearchBox mode="page" key={query} id="s-q" initialQuery={query} />
      {query ? (
        <>
          <p className="muted mt-4" aria-live="polite">{rows.length ? `${rows.length} ${rows.length === 1 ? "result" : "results"}` : ""}</p>
          {rows.length ? (
            <div className="flex flex-col rounded-none overflow-hidden">
              {rows.map((entry) => (
                <Link data-block key={`${entry.g}-${entry.h}`} className="flex gap-4 items-center py-4" href={entry.h}>
                  <Lead entry={entry} />
                  <span className="grow">
                    <b><Marked text={entry.t} query={query} /></b>
                    <span className="block muted">{kindLabel(entry)}{entry.s ? ` · ${entry.s}` : ""}</span>
                  </span>
                  <Icon name="right" size="sm" />
                </Link>
              ))}
            </div>
          ) : (
            <div className="empty">
              <p className="empty-t">No results for “{query}”.</p>
              <p>Try a last name, a state, or a district like NY-25. Search covers members of Congress, governors, 2026 federal races and Kentucky candidates.</p>
              <p className="mt-4 flex flex-wrap gap-3"><TextLink href="/races">Races</TextLink><TextLink href="/officeholders">Officeholders</TextLink></p>
            </div>
          )}
          <p className="mt-4"><TextLink href={`/ask?q=${encodeURIComponent(query)}`}>Ask about “{query}”</TextLink></p>
          {news.length ? (
            <>
              <h2 className="sub-h">News that mentions “{query}”</h2>
              <ul>
                {news.map((item) => (
                  <li className="py-3 border-b border-line" key={item.url}>
                    <p className="font-semibold">{item.title}</p>
                    <p className="flex flex-wrap gap-3 muted"><span>{item.source}</span><span>{dayLabel(item.date)}</span>{item.races.map((race) => <TextLink className="tap" key={race.raceId} href={`/races/${race.raceId}`}>See {race.short}</TextLink>)}</p>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </>
      ) : (
        <>
          <section className="mt-8" aria-labelledby="s-rc">
            <h2 id="s-rc" className="sub-h">U.S. Senate races</h2>
            <SenateRaces />
          </section>
          <section className="mt-8" aria-labelledby="s-st">
            <h2 id="s-st" className="sub-h">States</h2>
            <StateDirectory />
          </section>
          <p className="mt-4"><TextLink href="/ask">Or ask a question</TextLink></p>
        </>
      )}
    </PageShell>
  );
}
