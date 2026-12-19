import { TextLink } from "@/components/ui/TextLink";
import { PageShell } from "@/components/page/PageShell";
import { Section, sectionClasses } from "@/components/page/Section";
import { SourceFooter } from "@/components/page/SourceFooter";
import { pageMeta } from "@/lib/core/meta";
import { Chip } from "@/components/ui";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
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
  return pageMeta({
    title: `Local governments in ${state.name}`,
    description: `Every county, city, township, special district and school system in ${state.name}, with its type, county and website, from the Census Bureau.`,
    path: `/states/${code.toLowerCase()}/local-governments`,
    robots: filtered ? { index: false, follow: true } : undefined,
  });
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
    <PageShell
      title={<>Local governments in {config.name}</>}
      crumbs={[{ href: "/", label: "Home" }, { href: "/states", label: "States" }, { href: statePage, label: config.name }, { label: "Local governments" }]}
      lede={<>{number.format(summary.total)} counties, cities, townships, special districts and school systems, from the U.S. Census Bureau.</>}
    >

      <Section headingId="h-lg-search" title="Search and filter" titleClassName="sr">
        <GovernmentFilters code={code} counties={countyNames(state)} kinds={kinds} values={filters} idPrefix="lgp" />
        <div className="flex flex-wrap gap-3" role="group" aria-label="Filter by type">
          <Chip  active={type === ""} data-active={type === "" ? "true" : undefined} href={governmentsHref(code, { q, county })}>
            All types <span className={countClasses}>{number.format(Object.values(byType).reduce((sum, count) => sum + count, 0))}</span>
          </Chip>
          {GOVERNMENT_TYPES.map((item) => (
            <Chip key={item.id}  active={type === item.id} data-active={type === item.id ? "true" : undefined} href={governmentsHref(code, { q, county, type: item.id })}>
              {item.plural} <span className={countClasses}>{number.format(byType[item.id])}</span>
            </Chip>
          ))}
        </div>
      </Section>

      {county ? <CountyBoardPanel board={board} county={county} body={countyGovernment(state, county)} /> : null}

      <section className={sectionClasses} aria-labelledby="h-lg-results">
        <div className="sec-head flex [align-items:flex-end] justify-between gap-[16px] mb-[24px]">
          <div>
            <h2 id="h-lg-results" className="sec-t [font:700_var(--fs-3)/1.2_var(--serif)] tracking-[-.01em]">
              {result.total === 0 ? "No matches" : `${number.format(result.first)}–${number.format(result.last)} of ${number.format(result.total)}`}
            </h2>
            {active.length ? <p className="sec-sub text-(--text-muted) text-(--ink-2) mt-[6px] max-w-[64ch]">Showing {active.join(" · ")}</p> : null}
          </div>
          {active.length ? (
            <Link className="viewall" href={governmentsHref(code)}>Clear filters</Link>
          ) : null}
        </div>
        {result.total === 0 ? <p className="em-soon max-w-[none] [margin:6px_0_12px] text-(--text-muted) text-[16px]">No local governments match. Try a shorter name or another county.</p> : <GovernmentList page={result} />}
        <GovernmentPager code={code} page={result} query={filters} />
      </section>

      <GovernmentSourceLine />
      <details className="srcd max-w-[none] mt-[32px]">
        <summary>About this directory</summary>
        <ul className="lg-sources grid gap-[8px] [margin:8px_0] text-[16px] text-(--text-muted)" role="list">
          {sources.map((source) => (
            <li key={source.id}>
              <ExtLink className="xl" href={source.url} icon>{source.name}</ExtLink>{" "}
              — {source.covers} License: {source.license}. As of {source.asOf}.
            </li>
          ))}
        </ul>
        <SourceFooter>
          A blank means the source did not report it. “Dormant” is Census’s status for a unit with no recent activity. Governing-body labels are descriptive and may differ from local charters. “×2” means two offices with that title.
        </SourceFooter>
      </details>
      <p className="page-f flex flex-wrap [gap:8px_24px] items-center mt-[48px] pt-[24px] [border-top:1px_solid_var(--line)]"><TextLink href={statePage}>Back to {config.name}</TextLink></p>
    </PageShell>
  );
}

const countClasses = "ct [background:var(--band)] [border:1px_solid_var(--line)] rounded-card";
