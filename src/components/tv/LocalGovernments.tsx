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
import { Icon } from "./Icon";

const number = new Intl.NumberFormat("en-US");

/** Source line shown under every local-government view. */
export function GovernmentSourceLine() {
  return (
    <p className="src">
      Source:{" "}
      <ExtLink className="xl" href={DIRECTORY_CENSUS_URL} icon>
        U.S. Census Bureau, Government Units Listing
      </ExtLink>
      , as of {dayLabel(DIRECTORY_AS_OF)} (public domain). Websites are as governments reported them to the Census and may have changed.
    </p>
  );
}

/** Filter form. A plain GET form, so it works without JavaScript. */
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
  values: { q?: string; county?: string; type?: string; kind?: string };
  idPrefix?: string;
}) {
  const action = withBasePath(`/states/${code.toLowerCase()}/local-governments`);
  return (
    <form className="cj lg-form" action={action} method="get" role="search" aria-label="Search local governments">
      <div className="field lg-q">
        <label htmlFor={`${idPrefix}-q`}>Name</label>
        <input id={`${idPrefix}-q`} className="input" type="search" name="q" defaultValue={values.q ?? ""} maxLength={MAX_QUERY_LENGTH} placeholder="Fire, school, city of…" autoComplete="off" />
      </div>
      <div className="field">
        <label htmlFor={`${idPrefix}-county`}>County</label>
        <select id={`${idPrefix}-county`} className="input" name="county" defaultValue={values.county ?? ""}>
          <option value="">All counties</option>
          {counties.map((county) => (
            <option key={county} value={county}>
              {county}
            </option>
          ))}
        </select>
      </div>
      <div className="field">
        <label htmlFor={`${idPrefix}-type`}>Type</label>
        <select id={`${idPrefix}-type`} className="input" name="type" defaultValue={values.type ?? ""}>
          <option value="">All types</option>
          {GOVERNMENT_TYPES.map((type) => (
            <option key={type.id} value={type.id}>
              {type.label}
            </option>
          ))}
        </select>
      </div>
      {kinds ? (
        <div className="field">
          <label htmlFor={`${idPrefix}-kind`}>Function</label>
          <select id={`${idPrefix}-kind`} className="input" name="kind" defaultValue={values.kind ?? ""}>
            <option value="">Any function</option>
            {kinds.map((kind) => (
              <option key={kind} value={kind}>
                {kind}
              </option>
            ))}
          </select>
        </div>
      ) : null}
      <button className="btn red" type="submit">
        Search
      </button>
    </form>
  );
}

function CouncilLine({ council }: { council: NonNullable<Government["council"]> }) {
  return (
    <p className="lg-council">
      <span className="lg-k">Council offices:</span>{" "}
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

/** One government as a ruled row: name and type on the first line, its body, council and website below. */
export function GovernmentCard({ item }: { item: Government }) {
  const typeLabel = GOVERNMENT_TYPES.find((type) => type.id === item.type)?.label ?? "";
  return (
    <li className="lg-c">
      <div className="lg-h">
        <h3>{item.name}</h3>
        <p className="lg-m">
          {[typeLabel, item.kind, item.county].filter(Boolean).join(" · ")}
          {item.dormant ? <span className="lg-dormant"> · Dormant</span> : null}
        </p>
      </div>
      <div className="lg-d">
        {item.parent ? <p className="lg-p">Part of {item.parent}</p> : null}
        {item.body ? (
          <p className="lg-p">
            <span className="lg-k">Governing body:</span> {item.body}
          </p>
        ) : null}
        {item.council ? <CouncilLine council={item.council} /> : null}
      </div>
      {item.website ? (
        <p className="lg-web">
          <ExtLink className="xl" href={item.website} icon>
            {websiteLabel(item.website)}
          </ExtLink>
        </p>
      ) : null}
    </li>
  );
}

export function GovernmentList({ page }: { page: GovernmentPage }) {
  return (
    <ul className="lg-g" role="list">
      {page.items.map((item) => (
        <GovernmentCard key={item.id} item={item} />
      ))}
    </ul>
  );
}

export function GovernmentPager({ code, page, query }: { code: string; page: GovernmentPage; query: { q?: string; county?: string; type?: string; kind?: string } }) {
  if (page.pages <= 1) return null;
  return (
    <nav className="lg-pager" aria-label="Pages of local governments">
      {page.page > 1 ? (
        <Link className="btn outline sm" href={governmentsHref(code, { ...query, page: page.page - 1 })} rel="prev">
          <Icon name="left" size="sm" />
          Previous
        </Link>
      ) : (
        <span className="btn outline sm lg-off" aria-disabled="true">
          <Icon name="left" size="sm" />
          Previous
        </span>
      )}
      <p aria-live="polite">
        Page {number.format(page.page)} of {number.format(page.pages)}
      </p>
      {page.page < page.pages ? (
        <Link className="btn outline sm" href={governmentsHref(code, { ...query, page: page.page + 1 })} rel="next">
          Next
          <Icon name="right" size="sm" />
        </Link>
      ) : (
        <span className="btn outline sm lg-off" aria-disabled="true">
          Next
          <Icon name="right" size="sm" />
        </span>
      )}
    </nav>
  );
}

export function CountyBoardPanel({ board, county, body }: { board: CountyBoard | null; county: string; body: Government | null }) {
  return (
    <section className="lg-board" aria-label={`${county} county board`}>
      <h3>{county} board</h3>
      {body?.body ? (
        <p>
          <span className="lg-k">Governing body:</span> {body.body}
          {body.basis ? <span className="lg-basis"> (basis: {body.basis})</span> : null}
        </p>
      ) : null}
      {board ? (
        <>
          <ul role="list" className="lg-offices">
            {board.offices.map((office) => (
              <li key={`${office.title}-${office.method}`}>
                {office.title} {office.seats > 1 ? `×${office.seats}` : ""} <span className="lg-basis">({office.method})</span>
              </li>
            ))}
          </ul>
          <p className="src">
            Board offices:{" "}
            <ExtLink className="xl" href="https://whogoverns.org/data" icon>
              WhoGoverns
            </ExtLink>{" "}
            (CC0). Coverage varies by county.
          </p>
        </>
      ) : (
        <p className="em-soon">No county board offices are reported for this county in our records.</p>
      )}
    </section>
  );
}

/** "Local governments" section for a state page or /local: counts by type, a search form and a link to the full list. */
export async function LocalGovernmentsSection({ code, stateName, headingId = "h-lg", headingLevel = 2 }: { code: string; stateName: string; headingId?: string; headingLevel?: 2 | 3 }) {
  const summary = governmentSummary(code);
  const loading = loadGovernments(code);
  if (!summary || !loading) {
    return (
      <section className="sec lg" aria-labelledby={headingId} id="local-governments">
        <h2 id={headingId} className="sec-t">
          Local governments
        </h2>
        <p className="em-soon">The local government directory for {stateName} is missing from our records.</p>
      </section>
    );
  }
  const state: LoadedState = await loading;
  const Heading = headingLevel === 2 ? "h2" : "h3";
  const boards = summary.countiesWithBoardOffices;
  return (
    <section className="sec lg" aria-labelledby={headingId} id="local-governments">
      <div className="sec-head">
        <div>
          <Heading id={headingId} className="sec-t">
            Local governments
          </Heading>
          <p className="sec-sub">
            {number.format(summary.total)} governments and school systems in {stateName}, from the Census Bureau.
          </p>
        </div>
        <Link className="viewall" href={governmentsHref(code)}>
          Browse all {number.format(summary.total)}
          <Icon name="right" size="sm" />
        </Link>
      </div>
      <ul className="lg-types" role="list">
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
      <p className="lg-cov">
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

/** Counts by type for one county, with its board offices and a link to the filtered list. */
export async function CountyGovernmentsSection({ code, countyName, stateName }: { code: string; countyName: string; stateName: string }) {
  const loading = loadGovernments(code);
  if (!loading) return null;
  const state = await loading;
  const county = state.file.counties.find((name) => name === countyName || name === `${countyName} County`);
  if (!county) return null;
  const counts = countByType(state, { county });
  const total = Object.values(counts).reduce((sum, count) => sum + count, 0);
  return (
    <section className="sec lg" aria-labelledby="h-lg-county">
      <div className="sec-head">
        <div>
          <h2 id="h-lg-county" className="sec-t">
            Local governments in {county}
          </h2>
          <p className="sec-sub">
            {number.format(total)} governments and school systems in this county of {stateName}.
          </p>
        </div>
        <Link className="viewall" href={governmentsHref(code, { county })}>
          Browse all {number.format(total)}
          <Icon name="right" size="sm" />
        </Link>
      </div>
      <ul className="lg-types" role="list">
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
