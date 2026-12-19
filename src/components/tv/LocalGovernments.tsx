import { SourceFooter } from "@/components/page/SourceFooter";
import { FilterField, FilterSelect } from "@/components/page/FilterBar";
import { Section, sectionTitleClasses } from "@/components/page/Section";
import { Button, Input } from "@/components/ui";
import Link from "next/link";
import { withBasePath } from "@/lib/base-path";
import { dayLabel } from "@/lib/format";
import {
  DIRECTORY_AS_OF,
  DIRECTORY_CENSUS_URL,
  GOVERNMENT_TYPES,
  countByType,
  countyBoard,
  countyGovernment,
  countyNames,
  governmentSummary,
  governmentsHref,
  loadGovernments,
  MAX_QUERY_LENGTH,
  type CountyBoard,
  type Government,
  type GovernmentPage,
  type GovernmentType,
  type LoadedState,
  websiteLabel,
} from "@/lib/local/governments";
import { ExtLink } from "./ExtLink";
import { Icon } from "@/components/ui/Icon";

const number = new Intl.NumberFormat("en-US");

export function GovernmentSourceLine() {
  return (
    <SourceFooter>
      Source:{" "}
      <ExtLink className="xl" href={DIRECTORY_CENSUS_URL} icon>
        U.S. Census Bureau, Government Units Listing
      </ExtLink>
      , as of {dayLabel(DIRECTORY_AS_OF)} (public domain). Websites are as governments reported them to the Census and may have changed.
    </SourceFooter>
  );
}

export function GovernmentFilters({
  code,
  counties,
  kinds,
  values,
  idPrefix = "lg",
}: {
  code: string;
  counties: string[];
  kinds?: string[];
  values: { q?: string; county?: string; type?: string; kind?: string; };
  idPrefix?: string;
}) {
  const action = withBasePath(`/states/${code.toLowerCase()}/local-governments`);
  return (
    <form className="cj flex flex-wrap items-end gap-[12px] lg-form mt-[8px]" action={action} method="get" role="search" aria-label="Search local governments">
      <FilterField className="lg-q">
        <Input
          label="Name"
          id={`${idPrefix}-q`}
          type="search"
          name="q"
          defaultValue={values.q ?? ""}
          maxLength={MAX_QUERY_LENGTH}
          placeholder="Fire, school, city of…"
          autoComplete="off"
        />
      </FilterField>
      <FilterSelect
        label="County"
        id={`${idPrefix}-county`}
        name="county"
        defaultValue={values.county ?? ""}
        all="All counties"
        options={counties.map((county) => ({ value: county, label: county }))}
      />
      <FilterSelect
        label="Type"
        id={`${idPrefix}-type`}
        name="type"
        defaultValue={values.type ?? ""}
        all="All types"
        options={GOVERNMENT_TYPES.map((type) => ({ value: type.id, label: type.label }))}
      />
      {kinds ? (
        <FilterSelect
          label="Function"
          id={`${idPrefix}-kind`}
          name="kind"
          defaultValue={values.kind ?? ""}
          all="Any function"
          options={kinds.map((kind) => ({ value: kind, label: kind }))}
        />
      ) : null}
      <Button variant="primary" type="submit">
        Search
      </Button>
    </form>
  );
}

function CouncilLine({ council }: { council: NonNullable<Government["council"]>; }) {
  return (
    <p className="lg-council text-[16px] text-(--text) [overflow-wrap:anywhere]">
      <span className="text-(--text-muted)">Council offices:</span>{" "}
      {council.groups.map((group) => (group.seats > 1 ? `${group.title} ×${group.seats}` : group.title)).join(" · ")}
      {council.sources[0] ? (
        <>
          {" "}
          <ExtLink className="xl" href={council.sources[0]} label={`council source, ${council.sources.length} ${council.sources.length === 1 ? "page" : "pages"}`}>
            Source
          </ExtLink>
        </>
      ) : null}
    </p>
  );
}

function GovernmentCard({ item }: { item: Government; }) {
  const typeLabel = GOVERNMENT_TYPES.find((type) => type.id === item.type)?.label ?? "";
  return (
    <li className="lg-c grid flex-col [gap:8px_32px] [padding:16px_0] rounded-none [background:none] [border:0] [box-shadow:none] min-w-0 grid-cols-[minmax(0,_4fr)_minmax(0,_6fr)_auto] [border-bottom:1px_solid_var(--border)]">
      <div className="lg-h flex items-start justify-between gap-[10px]">
        <h3>{item.name}</h3>
        <p className="text-[16px] text-(--text-muted)">
          {[typeLabel, item.kind, item.county].filter(Boolean).join(" · ")}
          {item.dormant ? <span className="ml-[6px] [padding:2px_8px] rounded-ui [background:rgb(60_90_166_/_22%)] text-(--accent-t) font-bold text-[14px]"> · Dormant</span> : null}
        </p>
      </div>
      <div className="lg-d">
        {item.parent ? <p className="lg-p text-[16px] text-(--text) [overflow-wrap:anywhere]">Part of {item.parent}</p> : null}
        {item.body ? (
          <p className="lg-p text-[16px] text-(--text) [overflow-wrap:anywhere]">
            <span className="text-(--text-muted)">Governing body:</span> {item.body}
          </p>
        ) : null}
        {item.council ? <CouncilLine council={item.council} /> : null}
      </div>
      {item.website ? (
        <p className="lg-web mt-auto pt-[6px]">
          <ExtLink className="xl" href={item.website} icon>
            {websiteLabel(item.website)}
          </ExtLink>
        </p>
      ) : null}
    </li>
  );
}

export function GovernmentList({ page }: { page: GovernmentPage; }) {
  return (
    <ul className="lg-g grid-cols-[repeat(3,_minmax(0,_1fr))] gap-[16px] block [border-top:1px_solid_var(--border)]" role="list">
      {page.items.map((item) => (
        <GovernmentCard key={item.id} item={item} />
      ))}
    </ul>
  );
}

export function GovernmentPager({ code, page, query }: { code: string; page: GovernmentPage; query: { q?: string; county?: string; type?: string; kind?: string; }; }) {
  if (page.pages <= 1) return null;
  return (
    <nav className="lg-pager flex items-center justify-between gap-[12px] mt-[24px]" aria-label="Pages of local governments">
      {page.page > 1 ? (
        <Button variant="secondary" size="sm" href={governmentsHref(code, { ...query, page: page.page - 1 })} rel="prev">
          <Icon name="left" size="sm" />
          Previous
        </Button>
      ) : (
        <Button variant="secondary" size="sm" className="[opacity:.45] [cursor:not-allowed]" aria-disabled="true" disabled>
          <Icon name="left" size="sm" />
          Previous
        </Button>
      )}
      <p aria-live="polite">
        Page {number.format(page.page)} of {number.format(page.pages)}
      </p>
      {page.page < page.pages ? (
        <Button variant="secondary" size="sm" href={governmentsHref(code, { ...query, page: page.page + 1 })} rel="next">
          Next
          <Icon name="right" size="sm" />
        </Button>
      ) : (
        <Button variant="secondary" size="sm" className="[opacity:.45] [cursor:not-allowed]" aria-disabled="true" disabled>
          Next
          <Icon name="right" size="sm" />
        </Button>
      )}
    </nav>
  );
}

export function CountyBoardPanel({ board, county, body }: { board: CountyBoard | null; county: string; body: Government | null; }) {
  return (
    <section className="lg-board mt-[24px] [padding:4px_0_4px_16px] rounded-none [background:none] [border:0] [border-left:3px_solid_var(--border-strong)]" aria-label={`${county} county board`}>
      <h3>{county} board</h3>
      {body?.body ? (
        <p>
          <span className="text-(--text-muted)">Governing body:</span> {body.body}
          {body.basis ? <span className="text-(--text-muted) text-[14px]"> (basis: {body.basis})</span> : null}
        </p>
      ) : null}
      {board ? (
        <>
          <ul role="list" className="grid grid-cols-[repeat(auto-fill,_minmax(240px,_1fr))] [gap:4px_16px] [margin:10px_0] text-[16px] text-(--text)">
            {board.offices.map((office) => (
              <li key={`${office.title}-${office.method}`}>
                {office.title} {office.seats > 1 ? `×${office.seats}` : ""} <span className="text-(--text-muted) text-[14px]">({office.method})</span>
              </li>
            ))}
          </ul>
          <SourceFooter>
            Board offices:{" "}
            <ExtLink className="xl" href="https://whogoverns.org/data" icon>
              WhoGoverns
            </ExtLink>{" "}
            (CC0). Coverage varies by county.
          </SourceFooter>
        </>
      ) : (
        <p className="em-soon max-w-[none] [margin:6px_0_12px] text-(--text-muted) text-[16px]">No county board offices are reported for this county in our records.</p>
      )}
    </section>
  );
}

export async function LocalGovernmentsSection({ code, stateName, headingId = "h-lg", headingLevel = 2 }: { code: string; stateName: string; headingId?: string; headingLevel?: 2 | 3; }) {
  const summary = governmentSummary(code);
  const loading = loadGovernments(code);
  if (!summary || !loading) {
    return (
      <Section id="local-governments" headingId={headingId} title="Local governments" className={sectionClasses}>
        <p className="em-soon max-w-[none] [margin:6px_0_12px] text-(--text-muted) text-[16px]">The local government directory for {stateName} is missing from our records.</p>
      </Section>
    );
  }
  const state: LoadedState = await loading;
  const Heading = headingLevel === 2 ? "h2" : "h3";
  const boards = summary.countiesWithBoardOffices;
  return (
    <section className={sectionClasses} aria-labelledby={headingId} id="local-governments">
      <div className="sec-head flex [align-items:flex-end] justify-between gap-[16px] mb-[24px]">
        <div>
          <Heading id={headingId} className={sectionTitleClasses}>
            Local governments
          </Heading>
          <p className="sec-sub text-(--text-muted) text-(--ink-2) mt-[6px] max-w-[64ch]">
            {number.format(summary.total)} governments and school systems in {stateName}, from the Census Bureau.
          </p>
        </div>
        <Link className="viewall" href={governmentsHref(code)}>
          Browse all {number.format(summary.total)}
          <Icon name="right" size="sm" />
        </Link>
      </div>
      <ul className={lgTypesClasses} role="list">
        {summary.byType.map((type) => (
          <li key={type.id}>
            <Link href={governmentsHref(code, { type: type.id })}>
              <strong>{number.format(type.count)}</strong>
              <span>{type.plural}</span>
            </Link>
          </li>
        ))}
      </ul>
      <GovernmentFilters code={code} counties={countyNames(state)} values={{}} idPrefix={`lg-${code.toLowerCase()}-${headingId}`} />
      <p className="mt-[16px] text-[16px] text-(--text-muted) max-w-[72ch]">
        {boards > 0
          ? `County board offices are reported for ${number.format(boards)} of ${number.format(summary.counties)} counties. `
          : `County board offices are not in our records for ${stateName} yet. `}
        {summary.unitsWithCouncilOffices > 0
          ? `Council offices are listed for ${number.format(summary.unitsWithCouncilOffices)} cities, towns and townships.`
          : `Council offices are not in our records for ${stateName} yet.`}
      </p>
      <GovernmentSourceLine />
    </section>
  );
}

export type { GovernmentType };

export async function CountyGovernmentsSection({ code, countyName, stateName }: { code: string; countyName: string; stateName: string; }) {
  const loading = loadGovernments(code);
  if (!loading) return null;
  const state = await loading;
  const county = state.file.counties.find((name) => name === countyName || name === `${countyName} County`);
  if (!county) return null;
  const counts = countByType(state, { county });
  const total = Object.values(counts).reduce((sum, count) => sum + count, 0);
  return (
    <section className={sectionClasses} aria-labelledby="h-lg-county">
      <div className="sec-head flex [align-items:flex-end] justify-between gap-[16px] mb-[24px]">
        <div>
          <h2 id="h-lg-county" className={sectionTitleClasses}>
            Local governments in {county}
          </h2>
          <p className="sec-sub text-(--text-muted) text-(--ink-2) mt-[6px] max-w-[64ch]">
            {number.format(total)} governments and school systems in this county of {stateName}.
          </p>
        </div>
        <Link className="viewall" href={governmentsHref(code, { county })}>
          Browse all {number.format(total)}
          <Icon name="right" size="sm" />
        </Link>
      </div>
      <ul className={lgTypesClasses} role="list">
        {GOVERNMENT_TYPES.map((type) => (
          <li key={type.id}>
            <Link href={governmentsHref(code, { county, type: type.id })}>
              <strong>{number.format(counts[type.id])}</strong>
              <span>{type.plural}</span>
            </Link>
          </li>
        ))}
      </ul>
      <CountyBoardPanel board={countyBoard(state, county)} county={county} body={countyGovernment(state, county)} />
      <GovernmentSourceLine />
    </section>
  );
}

const sectionClasses = "sec [margin-top:var(--sec-gap)] lg";

const lgTypesClasses = "lg-types grid grid-cols-[repeat(5,_minmax(0,_1fr))] [margin:4px_0_20px] gap-[0] [border-top:1px_solid_var(--border)] [border-bottom:1px_solid_var(--border)]";
