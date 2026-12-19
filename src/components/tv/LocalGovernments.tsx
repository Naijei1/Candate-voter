import { Button, Input, Select } from "@/components/ui";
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
    <p className="src text-[16px] text-(--ink-2) mt-[16px] [&_a]:text-(--ink-2) [&_.ck]:text-(--ink) [&_.ck]:font-semibold [@media(max-width:760px)]:text-[16px] max-w-[none]">
      Source:{" "}
      <ExtLink className="xl [&_.ic.xs]:w-[14px] [&_.ic.xs]:h-[14px] [&_.ic.xs]:ml-[4px] [&_.ic.xs]:[vertical-align:-2px] [&_.ic.xs]:flex-none" href={DIRECTORY_CENSUS_URL} icon>
        U.S. Census Bureau, Government Units Listing
      </ExtLink>
      , as of {dayLabel(DIRECTORY_AS_OF)} (public domain). Websites are as governments reported them to the Census and may have changed.
    </p>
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
    <form className="cj flex flex-wrap items-end gap-[12px] [&_.field]:[min-width:min(280px,_100%)] [&_.field]:[flex:0_1_320px] [&_.field_label]:text-[16px] [&_.field_label]:text-(--text-muted) [@media(max-width:760px)]:[&_.ui-btn]:w-full lg-form [&_.field]:[flex:1_1_200px] [&_.field]:[min-width:min(200px,_100%)] [&_.lg-q]:[flex:2_1_260px] [@media(max-width:700px)]:[&_.ui-btn]:w-full mt-[8px]" action={action} method="get" role="search" aria-label="Search local governments">
      <div className="field flex flex-col gap-[6px] [&_label]:text-[16px] [&_label]:font-semibold lg-q">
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
      </div>
      <div className="field flex flex-col gap-[6px] [&_label]:text-[16px] [&_label]:font-semibold">
        <Select
          label="County"
          id={`${idPrefix}-county`}
          name="county"
          defaultValue={values.county ?? ""}
          options={[{ value: "", label: "All counties" }, ...counties.map((county) => ({ value: county, label: county }))]}
        />
      </div>
      <div className="field flex flex-col gap-[6px] [&_label]:text-[16px] [&_label]:font-semibold">
        <Select
          label="Type"
          id={`${idPrefix}-type`}
          name="type"
          defaultValue={values.type ?? ""}
          options={[{ value: "", label: "All types" }, ...GOVERNMENT_TYPES.map((type) => ({ value: type.id, label: type.label }))]}
        />
      </div>
      {kinds ? (
        <div className="field flex flex-col gap-[6px] [&_label]:text-[16px] [&_label]:font-semibold">
          <Select
            label="Function"
            id={`${idPrefix}-kind`}
            name="kind"
            defaultValue={values.kind ?? ""}
            options={[{ value: "", label: "Any function" }, ...kinds.map((kind) => ({ value: kind, label: kind }))]}
          />
        </div>
      ) : null}
      <Button variant="primary" type="submit">
        Search
      </Button>
    </form>
  );
}

function CouncilLine({ council }: { council: NonNullable<Government["council"]>; }) {
  return (
    <p className="lg-council text-[16px] text-(--text) [overflow-wrap:anywhere] [&_a]:inline-flex [&_a]:items-center [&_a]:min-h-[44px] [&_a]:[padding-inline:4px]">
      <span className="text-(--text-muted)">Council offices:</span>{" "}
      {council.groups.map((group) => (group.seats > 1 ? `${group.title} ×${group.seats}` : group.title)).join(" · ")}
      {council.sources[0] ? (
        <>
          {" "}
          <ExtLink className="xl [&_.ic.xs]:w-[14px] [&_.ic.xs]:h-[14px] [&_.ic.xs]:ml-[4px] [&_.ic.xs]:[vertical-align:-2px] [&_.ic.xs]:flex-none" href={council.sources[0]} label={`council source, ${council.sources.length} ${council.sources.length === 1 ? "page" : "pages"}`}>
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
    <li className="lg-c grid flex-col [gap:8px_32px] [padding:16px_0] rounded-none [background:none] [border:0] [box-shadow:none] min-w-0 grid-cols-[minmax(0,_4fr)_minmax(0,_6fr)_auto] [border-bottom:1px_solid_var(--border)] [&_.lg-h]:grid [&_.lg-h]:gap-[2px] [&_.lg-d]:grid [&_.lg-d]:gap-[4px] [&_.lg-d:empty]:hidden [&_.lg-web]:m-0 [&_.lg-web]:p-0 [&_.lg-web_a]:min-h-[44px] [&_.lg-web_a]:inline-flex [&_.lg-web_a]:items-center [@media(max-width:760px)]:grid-cols-[1fr]">
      <div className="lg-h [&_h3]:[font:700_16px/1.3_var(--sans)] [&_h3]:text-(--text) [&_h3]:[overflow-wrap:anywhere] flex items-start justify-between gap-[10px]">
        <h3>{item.name}</h3>
        <p className="text-[16px] text-(--text-muted)">
          {[typeLabel, item.kind, item.county].filter(Boolean).join(" · ")}
          {item.dormant ? <span className="ml-[6px] [padding:2px_8px] rounded-[999px] [background:rgb(60_90_166_/_22%)] text-(--accent-t) font-bold text-[14px]"> · Dormant</span> : null}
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
        <p className="lg-web [&_a]:inline-flex [&_a]:items-center [&_a]:gap-[6px] [&_a]:min-h-[44px] [&_a]:[margin-block:0] mt-auto pt-[6px]">
          <ExtLink className="xl [&_.ic.xs]:w-[14px] [&_.ic.xs]:h-[14px] [&_.ic.xs]:ml-[4px] [&_.ic.xs]:[vertical-align:-2px] [&_.ic.xs]:flex-none" href={item.website} icon>
            {websiteLabel(item.website)}
          </ExtLink>
        </p>
      ) : null}
    </li>
  );
}

export function GovernmentList({ page }: { page: GovernmentPage; }) {
  return (
    <ul className="lg-g [@media(max-width:1100px)]:grid-cols-[repeat(2,_minmax(0,_1fr))] [@media(max-width:700px)]:grid-cols-[minmax(0,_1fr)] grid-cols-[repeat(3,_minmax(0,_1fr))] gap-[16px] block [border-top:1px_solid_var(--border)]" role="list">
      {page.items.map((item) => (
        <GovernmentCard key={item.id} item={item} />
      ))}
    </ul>
  );
}

export function GovernmentPager({ code, page, query }: { code: string; page: GovernmentPage; query: { q?: string; county?: string; type?: string; kind?: string; }; }) {
  if (page.pages <= 1) return null;
  return (
    <nav className="lg-pager [&_p]:text-(--text-muted) [&_p]:text-[16px] [&_p]:text-center flex items-center justify-between gap-[12px] mt-[24px]" aria-label="Pages of local governments">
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
    <section className="lg-board mt-[24px] [padding:4px_0_4px_16px] rounded-none [background:none] [border:0] [&_h3]:[font:700_18px/1.3_var(--sans)] [&_h3]:text-(--text) [&_h3]:mb-[8px] [&_p]:text-[16px] [&_p]:text-(--text) [border-left:3px_solid_var(--border-strong)]" aria-label={`${county} county board`}>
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
          <p className="src text-[16px] text-(--ink-2) mt-[16px] [&_a]:text-(--ink-2) [&_.ck]:text-(--ink) [&_.ck]:font-semibold [@media(max-width:760px)]:text-[16px] max-w-[none]">
            Board offices:{" "}
            <ExtLink className="xl [&_.ic.xs]:w-[14px] [&_.ic.xs]:h-[14px] [&_.ic.xs]:ml-[4px] [&_.ic.xs]:[vertical-align:-2px] [&_.ic.xs]:flex-none" href="https://whogoverns.org/data" icon>
              WhoGoverns
            </ExtLink>{" "}
            (CC0). Coverage varies by county.
          </p>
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
      <section className={sectionClasses} aria-labelledby={headingId} id="local-governments">
        <h2 id={headingId} className={sectionTitleClasses}>
          Local governments
        </h2>
        <p className="em-soon max-w-[none] [margin:6px_0_12px] text-(--text-muted) text-[16px]">The local government directory for {stateName} is missing from our records.</p>
      </section>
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
          <p className="sec-sub text-(--text-muted) [@media(min-width:761px)]:text-[16px] text-(--ink-2) mt-[6px] max-w-[64ch]">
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
          <p className="sec-sub text-(--text-muted) [@media(min-width:761px)]:text-[16px] text-(--ink-2) mt-[6px] max-w-[64ch]">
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

const sectionClasses = [
  "sec [@media(max-width:760px)]:mt-[48px] [margin-top:var(--sec-gap)] [&_.sec-head_+_.sec]:mt-[32px]",
  "[&_.sec_+_.sec]:mt-[56px] [@media(max-width:760px)]:[&_.sec-head_+_.sec]:mt-[24px]",
  "[@media(max-width:760px)]:[&_.sec_+_.sec]:mt-[40px] [@media(max-width:760px)]:[body:has(.phead)_&]:mt-[24px] lg",
  "[&_.sec-head]:flex-wrap [&_.sec-head]:items-start [&_.viewall]:[white-space:normal]",
].join(" ");

const sectionTitleClasses = [
  "sec-t [body:has(.crumbs,_.page-root)_&:not(.sm)]:[border-left:0] [body:has(.crumbs,_.page-root)_&:not(.sm)]:pl-0",
  "[body:has(.crumbs,_.page-root)_&]:[border-left-color:var(--red-600)]",
  "[body:has(.crumbs,_.page-root)_&]:[border-left:0] [body:has(.crumbs,_.page-root)_&]:pl-0",
  "[font:700_var(--fs-3)/1.2_var(--serif)] tracking-[-.01em]",
].join(" ");

const lgTypesClasses = [
  "lg-types [&_a]:flex [&_a]:flex-col [&_a]:justify-end [&_a]:gap-[4px] [&_a]:min-h-[72px] [&_a]:h-full",
  "[&_a]:[padding:12px_16px] [&_a]:rounded-none [&_a]:[background:none] [&_a]:[border:0] [&_a]:no-underline",
  "[&_a]:text-(--text) [&_strong]:[font:700_28px/1.1_var(--serif)] [&_strong]:tabular-nums [&_span]:text-[16px]",
  "[&_span]:text-(--text-muted) [&_span]:[overflow-wrap:anywhere]",
  "[@media(max-width:1100px)]:grid-cols-[repeat(3,_minmax(0,_1fr))]",
  "[@media(max-width:700px)]:grid-cols-[repeat(2,_minmax(0,_1fr))] [@media(max-width:700px)]:[&_strong]:text-[22px]",
  "[&_li]:rounded-none [&_li_+_li_a]:[border-left:1px_solid_var(--border)] [&_li:first-child_a]:pl-0",
  "[&_a:hover]:[background:none] [&_a:hover]:[border-color:var(--border)] [&_a:hover_span]:underline",
  "[@media(max-width:700px)]:[&_li_+_li_a]:[border-left:0] [@media(max-width:700px)]:[&_li_a]:pl-0 grid",
  "grid-cols-[repeat(5,_minmax(0,_1fr))] [margin:4px_0_20px] gap-[0] [border-top:1px_solid_var(--border)]",
  "[border-bottom:1px_solid_var(--border)]",
].join(" ");
