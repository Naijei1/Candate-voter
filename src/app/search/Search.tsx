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
    <span className="ai w-[40px] h-[40px] rounded-[12px] grid [place-items:center] [background:var(--band)] text-(--text)">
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
    <div className="wrap [@media(max-width:760px)]:[padding-inline:16px] [margin:0_auto] [max-width:calc(var(--content)_+_2_*_var(--gutter))] [padding-inline:var(--gutter)] [&.page-top]:[padding-top:var(--page-top)] [&.page-top_>_h1:first-child]:mt-0 [&.page-top_>_.crumbs_+_h1]:mt-0 srch [&_>_:not(.crumbs)]:max-w-[none] [&_.composer.big]:max-w-[none] page-root [@media(min-width:761px)]:pt-[32px] [@media(max-width:600px)]:[&_.sec-head]:flex-wrap [@media(max-width:600px)]:[&_.sec-head]:items-start [@media(max-width:760px)]:[&:has(.nf)_>_.lede]:mt-[8px]">
      <h1 className="t-h1 [&.pt]:mt-[8px] [@media(max-width:760px)]:text-[36px] [@media(max-width:760px)]:[body:has(.chead)_&.pt]:text-[28px] [@media(max-width:760px)]:[body:has(.chead)_&.pt]:pt-[12px] [text-wrap:balance] text-(--text) [font:700_var(--fs-5)/1.15_var(--serif)] tracking-[-.02em] pt [p&]:text-[16px] [p&]:leading-[1.45] [&:has(~_.pmore[open])]:hidden font-semibold [&.rep]:text-(--text) [&.dem]:text-(--text) [&.ind]:text-(--text) [&.oth]:text-(--text) [&.wi]:text-(--text) [&.lib]:text-(--text) [&.kp]:text-(--text)">{query ? `Search: ${query}` : "Search"}</h1>
      <form className="composer flex gap-[8px] items-center [background:var(--surface)] [border:1px_solid_var(--line-2)] [padding:4px_4px_4px_16px] [&:focus-within]:[outline:3px_solid_var(--focus)] [&:focus-within]:[outline-offset:2px] [&_input]:[flex:1] [&_input]:min-w-0 [&_input]:min-h-[44px] [&_input]:[border:0] [&_input]:[background:none] [&_input]:text-(--ink) [&_input]:[font:400_18px_var(--sans)] [&_input]:[outline:none] [&_input]:p-0 [&.big]:mt-[32px] [&.big]:pl-[20px] [&.big_input]:min-h-[52px] [&.big_input]:text-[18px] [&_>_.ic]:text-(--ink-2) rounded-[999px] [@media(max-width:420px)]:[&.big]:flex-wrap [@media(max-width:420px)]:[&.big]:rounded-[12px] [@media(max-width:420px)]:[&.big]:p-[12px] [@media(max-width:420px)]:[&.big]:gap-[8px] [@media(max-width:420px)]:[&.big_input]:[flex:1_1_100%] [@media(max-width:420px)]:[&.big_input]:min-h-[48px] [@media(max-width:420px)]:[&.big_.ui-btn]:[flex:1_1_100%] [@media(max-width:420px)]:[&.big_.ui-btn]:justify-center [@media(max-width:420px)]:[&.big_.ui-btn]:min-h-[48px] big" role="search" action={withBasePath("/search")} method="get">
        <Icon name="search" />
        <Input hideLabel label="Search" id="s-q" name="q" defaultValue={query} autoComplete="off" placeholder="Name or district" maxLength={120} />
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
            <div className="rlist flex flex-col [border:0] rounded-none [background:none] overflow-hidden [&_>_*_+_*]:[border-top:1px_solid_var(--line)] [&_[hidden]]:hidden [&_.rrow.sr-row]:grid-cols-[48px_1fr_24px] [border-top:1px_solid_var(--border)] [border-bottom:1px_solid_var(--border)] [body:has(.crumbs,_.page-root)_&]:[border:0] [body:has(.crumbs,_.page-root)_&]:[border-top:1px_solid_var(--border)] [body:has(.crumbs,_.page-root)_&]:[border-bottom:1px_solid_var(--border)] [body:has(.crumbs,_.page-root)_&]:rounded-none [body:has(.crumbs,_.page-root)_&]:[background:none] [&_.rrow]:[padding-inline:0]">
              {rows.map((entry) => (
                <Link key={`${entry.g}-${entry.h}`} className="rrow grid grid-cols-[48px_1fr_auto_auto_24px] gap-[16px] items-center [padding:14px_20px] no-underline text-(--ink) min-h-[72px] [&:hover]:[background:var(--band)] [&_.num]:w-[44px] [&_.num]:h-[44px] [&_.num]:rounded-[50%] [&_.num]:grid [&_.num]:[place-items:center] [&_.num]:[background:var(--surface-2)] [&_.num]:text-(--text) [&_.num]:[font:700_18px/1.15_var(--serif)] [&_.rt]:flex [&_.rt]:flex-col [&_.rt]:min-w-0 [&_.rt_b]:text-[18px] [&_.rt_span]:text-[16px] [&_.rt_span]:text-(--ink-2) [&_.end]:text-(--ink-2) [&_.rt_b]:[overflow-wrap:anywhere] [@media(max-width:760px)]:grid-cols-[44px_1fr_24px] [@media(max-width:760px)]:[padding:12px_16px] [@media(max-width:760px)]:[&_.faces]:hidden [@media(max-width:760px)]:[&_.yours-tag]:hidden [@media(max-width:760px)]:[&_.rr-gap]:hidden sr-row" href={entry.h}>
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
            <Link href={`/ask?q=${encodeURIComponent(query)}`}>Ask about “{query}”</Link>
          </p>
          {news.length ? (
            <>
              <h2 className="sub-h [&:first-child]:mt-0 text-(--text) [font:700_22px/1.2_var(--serif)] [margin:40px_0_8px]">News that mentions “{query}”</h2>
              <ul className="news [border-top:1px_solid_var(--line)] [&:not(.big)_.nt]:[font:600_16px/1.4_var(--sans)] [@media(min-width:761px)]:[&.big_.nitem]:grid [@media(min-width:761px)]:[&.big_.nitem]:grid-cols-[120px_minmax(0,_1fr)_auto] [@media(min-width:761px)]:[&.big_.nitem]:[column-gap:24px] [@media(min-width:761px)]:[&.big_.nitem]:[align-items:start] [@media(min-width:761px)]:[&.big_.nitem_.nd]:pt-[4px] [@media(min-width:761px)]:[&.big_.nimg]:w-[200px] [@media(min-width:761px)]:[&.big_.nimg]:h-[134px] [@media(min-width:761px)]:[&.big_.nimg]:m-0 [@media(min-width:761px)]:[&.big_.nimg]:[order:0] [@media(max-width:760px)]:[&.big_.nitem]:flex-wrap [@media(max-width:760px)]:[&.big_.nitem_.nd]:[flex:1_0_100%] [@media(max-width:760px)]:[&.big_.nitem_.nd]:[order:-1] [@media(max-width:760px)]:[&.big_.nb]:[flex:1_1_0] [&_li]:max-w-[none] [@media(min-width:761px)]:[&.big_.nitem:not(:has(.nimg))]:grid-cols-[120px_minmax(0,_1fr)]">
                {news.map((item) => (
                  <li className="nitem flex gap-[20px] [padding:20px_0] [border-bottom:1px_solid_var(--line)] [&[hidden]]:hidden [@media(max-width:760px)]:gap-[12px] items-start [&_.nd]:text-[14px] [&_.nd]:font-semibold [&_.nd]:text-(--text-muted) [&_.nd]:tabular-nums [&_.nd]:whitespace-nowrap [@media(min-width:761px)]:[&_.nd]:text-[14px] [@media(max-width:760px)]:[&_.nd]:text-[16px]" key={item.url}>
                    <div className="nb min-w-0 flex-col items-start [&_.nt]:[font:600_18px/1.35_var(--sans)] grid gap-[16px] [&_>_.motion-b]:[justify-self:end] [&_>_.motion-b]:mr-[40px] [@media(max-width:760px)]:[&_>_.motion-b]:mr-[16px]">
                      <ExtLink className="nt [font:700_18px/1.2_var(--serif)] text-(--ink) no-underline [&:hover]:underline [&:hover]:text-(--link) [overflow-wrap:anywhere] [@media(max-width:760px)]:text-[18px] [&_>_.ic.xs]:ml-[6px] [&_>_.ic.xs]:[vertical-align:-2px]" href={item.url}>
                        {item.title}
                      </ExtLink>
                      <p className="nm flex flex-wrap [gap:4px_16px] text-[16px] text-(--ink-2) [&_>_span:first-child]:font-semibold [&_>_span:first-child]:text-(--text-muted) [@media(min-width:761px)]:text-[14px] [@media(max-width:760px)]:text-[16px]">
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
            <h2 id="s-cty" className="sub-h [&:first-child]:mt-0 text-(--text) [font:700_22px/1.2_var(--serif)] [margin:40px_0_8px]">
              Counties
            </h2>
            <ul className="pick flex flex-wrap gap-[8px] [list-style:none] p-0 [margin:16px_0_0] [&_.chip]:font-semibold" role="list" aria-labelledby="s-cty">
              {state.quickCounties.map((county) => (
                <li key={county}>
                  <Chip  href={`/ballot?county=${encodeURIComponent(county)}`}>
                    {county}
                  </Chip>
                </li>
              ))}
              <li>
                <Chip  className="more [font:600_16px_var(--sans)] text-(--link) [background:none] [border:0] [padding:10px_4px] [margin:-10px_0] cursor-pointer underline [text-underline-offset:3px] [button&]:min-h-[44px]" href="/ballot">
                  Another county
                  <Icon name="right" size="sm" />
                </Chip>
              </li>
            </ul>
          </section>
          <section className={sSugClasses} aria-labelledby="s-rc">
            <h2 id="s-rc" className="sub-h [&:first-child]:mt-0 text-(--text) [font:700_22px/1.2_var(--serif)] [margin:40px_0_8px]">
              Races
            </h2>
            <ul className="pick flex flex-wrap gap-[8px] [list-style:none] p-0 [margin:16px_0_0] [&_.chip]:font-semibold" role="list" aria-labelledby="s-rc">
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
            <Link href="/ask">Or ask a question</Link>
          </p>
        </>
      )}
    </div>
  );
}

const sSugClasses = [
  "s-sug [&_.pick_>_li]:flex [&_.sub-h]:[margin:0_0_4px] [&_.sub-h]:text-[18px] [&_.pick]:mt-[8px]",
  "[&_.pick]:items-center [&_.pick]:flex [&_.pick]:flex-wrap [&_.pick]:[gap:0_20px] [&_.pick]:[list-style:none]",
  "[&_.pick]:p-0 [&_.pick_.chip]:min-h-[44px] [&_.pick_.chip]:p-0 [&_.pick_.chip]:[border:0]",
  "[&_.pick_.chip]:rounded-none [&_.pick_.chip]:[background:none] [&_.pick_.chip]:text-(--accent-t)",
  "[&_.pick_.chip]:underline [&_.pick_.chip]:[text-underline-offset:3px] [&_.pick_.chip]:[font-weight:500]",
  "[&_.pick_.chip]:[box-shadow:none] [&_.pick_.chip.more]:no-underline [&_.pick_.chip.more]:text-(--text) mt-[32px]",
].join(" ");
