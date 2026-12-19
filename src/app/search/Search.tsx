import { TextLink } from "@/components/ui/TextLink";
import { Button, Input, Chip } from "@/components/ui";
import Link from "next/link";
import { Fragment } from "react";
import { ExtLink } from "@/components/tv/ExtLink";
import { Icon } from "@/components/ui/Icon";
import { withBasePath } from "@/lib/base-path";
import { dayLabel } from "@/lib/format";
import { searchIndex, type IndexEntry } from "@/lib/tv/index-search";
import { stateConfig } from "@/lib/states";
import { newsFeed } from "@/lib/tv/news";
import { allRaces } from "@/lib/tv/people";
import { siteIndex } from "@/lib/tv/site-index";

type PageProps = { searchParams: Promise<{ q?: string | string[] }> };

const KIND: Record<IndexEntry["g"], string> = { Pages: "Page", Races: "Race", Candidates: "Candidate", Committees: "Committee" };

function Marked({ text, query }: { text: string; query: string }) {
  const q = query.trim();
  if (!q) return <>{text}</>;
  const parts = text.split(new RegExp(`(${q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`, "ig"));
  return <>{parts.map((part, index) => (index % 2 ? <mark key={index}>{part}</mark> : <Fragment key={index}>{part}</Fragment>))}</>;
}

function Lead({ entry }: { entry: IndexEntry }) {
  if (entry.img !== undefined) {
    return <span className="face">{entry.img ? <img src={entry.img} alt="" width={48} height={48} loading="lazy" /> : null}</span>;
  }
  return (
    <span className="ai w-[40px] h-[40px] rounded-card grid [place-items:center] [background:var(--band)] text-(--text)">
      <Icon name={entry.i ?? "info"} size="sm" />
    </span>
  );
}

export default async function SearchPage({ searchParams }: PageProps) {
  const state = stateConfig();
  const raw = (await searchParams).q;
  const query = (Array.isArray(raw) ? raw[0] : raw)?.trim().slice(0, 120) ?? "";
  const rows = query ? searchIndex(siteIndex(), query, 12) : [];
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const news = query ? (await newsFeed()).filter((item) => words.every((word) => item.title.toLowerCase().includes(word))).slice(0, 4) : [];
  return (
    <div className="wrap [margin:0_auto] [max-width:calc(var(--content)_+_2_*_var(--gutter))] [padding-inline:var(--gutter)] srch page-root">
      <h1 className="t-h1 [text-wrap:balance] text-(--text) [font:700_var(--fs-5)/1.15_var(--serif)] tracking-[-.02em] pt font-semibold">{query ? `Search: ${query}` : "Search"}</h1>
      <form className="mt-8 grid grid-cols-[1fr_auto] items-center gap-3" role="search" action={withBasePath("/search")} method="get">
        <Input leadingIcon="search" hideLabel label="Search" id="s-q" name="q" defaultValue={query} autoComplete="off" placeholder="Name or district" maxLength={120} />
        <Button variant="primary" type="submit">
          Search
        </Button>
      </form>
      {query ? (
        <>
          <p className="muted text-(--ink-2) s-count mt-[16px]" aria-live="polite">
            {rows.length ? `${rows.length} ${rows.length === 1 ? "result" : "results"}` : ""}
          </p>
          {rows.length ? (
            <div className="rlist flex flex-col [border:0] rounded-none [background:none] overflow-hidden [border-top:1px_solid_var(--border)] [border-bottom:1px_solid_var(--border)]">
              {rows.map((entry) => (
                <Link key={`${entry.g}-${entry.h}`} className="rrow grid grid-cols-[48px_1fr_auto_auto_24px] gap-[16px] items-center [padding:14px_20px] no-underline text-(--ink) min-h-[72px] sr-row" href={entry.h}>
                  <Lead entry={entry} />
                  <span className="rt">
                    <b>
                      <Marked text={entry.t} query={query} />
                    </b>
                    <span>
                      {KIND[entry.g]}
                      {entry.s ? `, ${entry.s}` : ""}
                    </span>
                  </span>
                  <Icon name="right" size="sm" />
                </Link>
              ))}
            </div>
          ) : (
            <div className="empty">
              <p className="empty-t [font:700_22px/1.2_var(--serif)]">No results for “{query}”.</p>
              <p>THE VOTE has U.S. Senate and House races. Try a name or “District 4”.</p>
            </div>
          )}
          <p className="mt-[16px]">
            <TextLink href={`/ask?q=${encodeURIComponent(query)}`}>Ask about “{query}”</TextLink>
          </p>
          {news.length ? (
            <>
              <h2 className="sub-h text-(--text) [font:700_22px/1.2_var(--serif)] [margin:40px_0_8px]">News that mentions “{query}”</h2>
              <ul className="news [border-top:1px_solid_var(--line)]">
                {news.map((item) => (
                  <li className="nitem flex gap-[20px] [padding:20px_0] [border-bottom:1px_solid_var(--line)] items-start" key={item.url}>
                    <div className="nb min-w-0 flex-col items-start grid gap-[16px]">
                      <ExtLink className="nt [font:700_18px/1.2_var(--serif)] text-(--ink) no-underline [overflow-wrap:anywhere]" href={item.url}>
                        {item.title}
                      </ExtLink>
                      <p className="nm flex flex-wrap [gap:4px_16px] text-[16px] text-(--ink-2)">
                        <span>{item.source}</span>
                        <span>{dayLabel(item.date)}</span>
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </>
      ) : (
        <>
          <section className={sSugClasses} aria-labelledby="s-cty">
            <h2 id="s-cty" className="sub-h text-(--text) [font:700_22px/1.2_var(--serif)] [margin:40px_0_8px]">
              Counties
            </h2>
            <ul className="pick flex flex-wrap gap-3 [list-style:none] p-0 [margin:16px_0_0]" role="list" aria-labelledby="s-cty">
              {state.quickCounties.map((county) => (
                <li key={county}>
                  <Chip  href={`/ballot?county=${encodeURIComponent(county)}`}>
                    {county}
                  </Chip>
                </li>
              ))}
              <li>
                <Chip href="/ballot">
                  Another county
                  <Icon name="right" size="sm" />
                </Chip>
              </li>
            </ul>
          </section>
          <section className={sSugClasses} aria-labelledby="s-rc">
            <h2 id="s-rc" className="sub-h text-(--text) [font:700_22px/1.2_var(--serif)] [margin:40px_0_8px]">
              Races
            </h2>
            <ul className="pick flex flex-wrap gap-3 [list-style:none] p-0 [margin:16px_0_0]" role="list" aria-labelledby="s-rc">
              {allRaces(state).map((race) => (
                <li key={race.raceId}>
                  <Chip  href={`/races/${race.raceId}`}>
                    {race.office === "senate" ? "U.S. Senate" : race.short}
                  </Chip>
                </li>
              ))}
            </ul>
          </section>
          <p className="mt-[16px]">
            <TextLink href="/ask">Or ask a question</TextLink>
          </p>
        </>
      )}
    </div>
  );
}

const sSugClasses = "s-sug mt-[32px]";
