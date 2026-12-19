import { Chip } from "@/components/ui";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Crumbs } from "@/components/ui/Guide";
import {
  CountyBoardPanel,
  GovernmentFilters,
  GovernmentList,
  GovernmentPager,
  GovernmentSourceLine,
} from "@/components/tv/LocalGovernments";
import { ExtLink } from "@/components/tv/ExtLink";
import {
  DIRECTORY_SOURCES,
  GOVERNMENT_TYPES,
  cleanQuery,
  countByType,
  countyBoard,
  countyGovernment,
  countyNames,
  governmentSummary,
  governmentType,
  type GovernmentType,
  governmentsHref,
  loadGovernments,
  searchGovernments,
  typeLabel,
} from "@/lib/local/governments";
import { US_POSTALS } from "@/lib/geo/us-states";
import { isStateCode, stateConfig } from "@/lib/states";

export const runtime = "nodejs";

type Params = { state: string };
type Search = Record<string, string | string[] | undefined>;
type PageProps = { params: Promise<Params>; searchParams: Promise<Search> };

const number = new Intl.NumberFormat("en-US");

function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

function pageNumber(value: string): number {
  return /^\d{1,5}$/.test(value) ? Math.max(1, Number(value)) : 1;
}

export async function generateMetadata({ params, searchParams }: PageProps): Promise<Metadata> {
  const code = (await params).state.toUpperCase();
  if (!US_POSTALS.has(code) || !isStateCode(code) || !governmentSummary(code)) return { title: "State not found", robots: { index: false } };
  const state = stateConfig(code);
  const filtered = Object.keys(await searchParams).length > 0;
  return {
    title: `Local governments in ${state.name}`,
    description: `Every county, city, township, special district and school system in ${state.name}, with its type, county and website, from the Census Bureau.`,
    alternates: { canonical: `/states/${code.toLowerCase()}/local-governments` },
    robots: filtered ? { index: false, follow: true } : undefined,
  };
}

export default async function LocalGovernmentsPage({ params, searchParams }: PageProps) {
  const raw = (await params).state;
  const code = raw.toUpperCase();
  if (raw !== raw.toLowerCase() || !isStateCode(code)) notFound();
  const loading = loadGovernments(code);
  const summary = governmentSummary(code);
  if (!loading || !summary) notFound();
  const state = await loading;
  const config = stateConfig(code);
  const query = await searchParams;
  const q = cleanQuery(first(query.q));
  const county = state.file.counties.includes(first(query.county)) ? first(query.county) : "";
  const type: GovernmentType | "" = governmentType(first(query.type)) ?? "";
  const kind = state.file.types.includes(first(query.kind)) ? first(query.kind) : "";
  const filters = { q, county, type, kind };
  const result = searchGovernments(state, { ...filters, page: pageNumber(first(query.page)) });
  const byType = countByType(state, { q, county });
  const kinds = [...new Set(state.file.rows.filter((row) => !type || GOVERNMENT_TYPES.find((item) => item.id === type)?.categories.some((category) => state.file.categories.indexOf(category) === row[2])).map((row) => row[3]))]
    .map((index) => state.file.types[index] as string)
    .sort((a, b) => a.localeCompare(b, "en"));
  const board = county ? countyBoard(state, county) : null;
  const active = [q && `“${q}”`, county, type && typeLabel(type), kind].filter(Boolean);
  const statePage = `/states/${code.toLowerCase()}`;
  const sources = DIRECTORY_SOURCES.filter((source) => ["census", "whogoverns", "civicpatch"].includes(source.id));

  return (
    <div className="wrap [@media(max-width:760px)]:[padding-inline:16px] [margin:0_auto] [max-width:calc(var(--content)_+_2_*_var(--gutter))] [padding-inline:var(--gutter)] [&.page-top]:[padding-top:var(--page-top)] [&.page-top_>_h1:first-child]:mt-0 [&.page-top_>_.crumbs_+_h1]:mt-0 page-root [@media(min-width:761px)]:pt-[32px] [@media(max-width:600px)]:[&_.sec-head]:flex-wrap [@media(max-width:600px)]:[&_.sec-head]:items-start [@media(max-width:760px)]:[&:has(.nf)_>_.lede]:mt-[8px]">
      <Crumbs items={[{ href: "/", label: "Home" }, { href: "/states", label: "States" }, { href: statePage, label: config.name }, { label: "Local governments" }]} />
      <h1 className="t-h1 [&.pt]:mt-[8px] [@media(max-width:760px)]:text-[36px] [@media(max-width:760px)]:[body:has(.chead)_&.pt]:text-[28px] [@media(max-width:760px)]:[body:has(.chead)_&.pt]:pt-[12px] [text-wrap:balance] text-(--text) [font:700_var(--fs-5)/1.15_var(--serif)] tracking-[-.02em] pt [p&]:text-[16px] [p&]:leading-[1.45] [&:has(~_.pmore[open])]:hidden font-semibold [&.rep]:text-(--text) [&.dem]:text-(--text) [&.ind]:text-(--text) [&.oth]:text-(--text) [&.wi]:text-(--text) [&.lib]:text-(--text) [&.kp]:text-(--text)">Local governments in {config.name}</h1>
      <p className="lede text-[18px] text-(--text-muted) mt-[12px] max-w-[62ch] [@media(max-width:760px)]:text-[18px] [@media(max-width:760px)]:[body:has(.chead)_&]:text-[16px] [@media(max-width:760px)]:[body:has(.chead)_&]:[margin-block:4px_8px] [@media(min-width:761px)]:text-[18px] [&.sm]:text-[16px] [&.sm]:mt-0 [&.sm]:mb-[16px]">
        {number.format(summary.total)} counties, cities, townships, special districts and school systems, from the U.S. Census Bureau.
      </p>

      <section className={sectionClasses} aria-labelledby="h-lg-search">
        <h2 id="h-lg-search" className="sr">Search and filter</h2>
        <GovernmentFilters code={code} counties={countyNames(state)} kinds={kinds} values={filters} idPrefix="lgp" />
        <div className="chips flex flex-wrap gap-[8px] [&.col]:flex-col [&.col]:items-stretch [@media(max-width:600px)]:[&_.chip]:pt-[8px] [@media(max-width:600px)]:[&_.chip]:pb-[8px] [&.col_.chip]:rounded-[12px] [&.col_.chip]:[padding:10px_14px] [&.col_.chip]:min-h-[44px] [&[role='group']]:flex [&[role='group']]:flex-wrap [&[role='group']]:[gap:0_24px] [&[role='group']]:[border-bottom:1px_solid_var(--border)] [&[role='group']]:mb-[16px] [&_>_a.chip]:min-h-[44px] [&_>_a.chip]:p-0 [&_>_a.chip]:[border:0] [&_>_a.chip]:rounded-none [&_>_a.chip]:[background:none] [&_>_a.chip]:text-(--link) [&_>_a.chip]:font-normal [&_>_a.chip]:underline [&_>_a.chip]:[text-underline-offset:3px] [&_>_a.chip:hover]:text-(--text) [&_>_a.chip:hover]:[background:none] lg-chips [&_.chip[aria-current='true']]:[background:var(--accent)] [&_.chip[aria-current='true']]:text-(--on-accent) [&_.chip[aria-current='true']]:[border-color:var(--accent)] [&_.chip[aria-current='true']_.ct]:[color:inherit] [&_.chip[aria-current='true']_.ct]:font-bold flex flex-wrap [gap:0_24px] [border-bottom:1px_solid_var(--border)] mb-[16px] [&_.chip_.ct]:text-(--text-muted) [&_.chip_.ct]:font-normal mt-[20px]" role="group" aria-label="Filter by type">
          <Chip  active={type === ""} data-active={type === "" ? "true" : undefined} href={governmentsHref(code, { q, county })}>
            All types <span className={countClasses}>{number.format(Object.values(byType).reduce((sum, count) => sum + count, 0))}</span>
          </Chip>
          {GOVERNMENT_TYPES.map((item) => (
            <Chip key={item.id}  active={type === item.id} data-active={type === item.id ? "true" : undefined} href={governmentsHref(code, { q, county, type: item.id })}>
              {item.plural} <span className={countClasses}>{number.format(byType[item.id])}</span>
            </Chip>
          ))}
        </div>
      </section>

      {county ? <CountyBoardPanel board={board} county={county} body={countyGovernment(state, county)} /> : null}

      <section className={sectionClasses} aria-labelledby="h-lg-results">
        <div className="sec-head flex [align-items:flex-end] justify-between gap-[16px] mb-[24px]">
          <div>
            <h2 id="h-lg-results" className="sec-t [body:has(.crumbs,_.page-root)_&:not(.sm)]:[border-left:0] [body:has(.crumbs,_.page-root)_&:not(.sm)]:pl-0 [body:has(.crumbs,_.page-root)_&]:[border-left-color:var(--red-600)] [body:has(.crumbs,_.page-root)_&]:[border-left:0] [body:has(.crumbs,_.page-root)_&]:pl-0 [font:700_var(--fs-3)/1.2_var(--serif)] tracking-[-.01em]">
              {result.total === 0 ? "No matches" : `${number.format(result.first)}–${number.format(result.last)} of ${number.format(result.total)}`}
            </h2>
            {active.length ? <p className="sec-sub text-(--text-muted) [@media(min-width:761px)]:text-[16px] text-(--ink-2) mt-[6px] max-w-[64ch]">Showing {active.join(" · ")}</p> : null}
          </div>
          {active.length ? (
            <Link className="viewall" href={governmentsHref(code)}>Clear filters</Link>
          ) : null}
        </div>
        {result.total === 0 ? <p className="em-soon max-w-[none] [margin:6px_0_12px] text-(--text-muted) text-[16px]">No local governments match. Try a shorter name or another county.</p> : <GovernmentList page={result} />}
        <GovernmentPager code={code} page={result} query={filters} />
      </section>

      <GovernmentSourceLine />
      <details className="srcd [&_>_summary]:cursor-pointer [&_>_summary]:inline-flex [&_>_summary]:items-center [&_>_summary]:min-h-[44px] [&_>_summary]:font-semibold [&_>_summary]:text-(--link) [&[open]_>_summary]:mb-[4px] max-w-[none] mt-[32px]">
        <summary>About this directory</summary>
        <ul className="lg-sources [&_a]:inline-flex [&_a]:items-center [&_a]:min-h-[44px] grid gap-[8px] [margin:8px_0] text-[16px] text-(--text-muted)" role="list">
          {sources.map((source) => (
            <li key={source.id}>
              <ExtLink className="xl [&_.ic.xs]:w-[14px] [&_.ic.xs]:h-[14px] [&_.ic.xs]:ml-[4px] [&_.ic.xs]:[vertical-align:-2px] [&_.ic.xs]:flex-none" href={source.url} icon>{source.name}</ExtLink>{" "}
              — {source.covers} License: {source.license}. As of {source.asOf}.
            </li>
          ))}
        </ul>
        <p className="src text-[16px] text-(--ink-2) mt-[16px] [&_a]:text-(--ink-2) [&_.ck]:text-(--ink) [&_.ck]:font-semibold [@media(max-width:760px)]:text-[16px] max-w-[none]">
          A blank means the source did not report it. “Dormant” is Census’s status for a unit with no recent activity. Governing-body labels are descriptive and may differ from local charters. “×2” means two offices with that title.
        </p>
      </details>
      <p className="page-f [&_a]:min-h-[44px] [&_a]:inline-flex [&_a]:items-center flex flex-wrap [gap:8px_24px] items-center mt-[48px] pt-[24px] [border-top:1px_solid_var(--line)]"><Link href={statePage}>Back to {config.name}</Link></p>
    </div>
  );
}

const sectionClasses = [
  "sec [@media(max-width:760px)]:mt-[48px] [margin-top:var(--sec-gap)] [&_.sec-head_+_.sec]:mt-[32px]",
  "[&_.sec_+_.sec]:mt-[56px] [@media(max-width:760px)]:[&_.sec-head_+_.sec]:mt-[24px]",
  "[@media(max-width:760px)]:[&_.sec_+_.sec]:mt-[40px] [@media(max-width:760px)]:[body:has(.phead)_&]:mt-[24px]",
].join(" ");

const countClasses = [
  "ct [background:var(--band)] [border:1px_solid_var(--line)] rounded-[12px] [&[open]]:[flex-basis:100%]",
  "[&_>_summary]:cursor-pointer [&_>_summary]:min-h-[44px] [&_>_summary]:inline-flex [&_>_summary]:items-center",
  "[&_>_summary]:gap-[8px] [&_>_summary]:[padding:0_14px] [&_>_summary]:font-semibold [&_>_summary]:text-(--link)",
  "[&_>_summary]:[list-style:none]",
].join(" ");
