import { SourceFooter } from "@/components/page/SourceFooter"; import { FilterField, FilterSelect } from "@/components/page/FilterBar"; import { Section, sectionTitleClasses } from "@/components/page/Section";
import { Button, Input } from "@/components/ui"; import { NavigationLink as Link } from "@/components/ui/TextLink"; import { withBasePath } from "@/lib/base-path"; import { dayLabel } from "@/lib/format";
import { DIRECTORY_AS_OF, DIRECTORY_CENSUS_URL, GOVERNMENT_TYPES, MAX_QUERY_LENGTH, countByType, countyBoard, countyGovernment, countyNames, governmentSummary, governmentsHref, loadGovernments, websiteLabel, type CountyBoard, type Government, type GovernmentPage, type GovernmentType, type LoadedState } from "@/lib/local/index";
import { ExtLink } from "@/components/tv/ExtLink"; import { Icon } from "@/components/ui/Icon";
const number = new Intl.NumberFormat("en-US");
export function GovernmentSourceLine() {
  return (<SourceFooter>Source:{" "}<ExtLink href={DIRECTORY_CENSUS_URL} icon>U.S. Census Bureau, Government Units Listing</ExtLink>, as of {dayLabel(DIRECTORY_AS_OF)} (public domain). Websites are as governments reported them to the Census and may have changed.</SourceFooter>); }
export function GovernmentFilters({ code, counties, kinds, values, idPrefix = "lg", }: { code: string; counties: string[]; kinds?: string[]; values: { q?: string; county?: string; type?: string; kind?: string; }; idPrefix?: string; }) {
  const action = withBasePath(`/states/${code.toLowerCase()}/local-governments`);
  return (<form className="flex flex-wrap items-end gap-3 mt-2" action={action} method="get" role="search" aria-label="Search local governments">
      <FilterField><Input label="Name" id={`${idPrefix}-q`} type="search" name="q" defaultValue={values.q ?? ""} maxLength={MAX_QUERY_LENGTH} placeholder="Fire, school, city of…" autoComplete="off" /></FilterField>
      <FilterSelect label="County" id={`${idPrefix}-county`} name="county" defaultValue={values.county ?? ""} all="All counties" options={counties.map((county) => ({ value: county, label: county }))} />
      <FilterSelect label="Type" id={`${idPrefix}-type`} name="type" defaultValue={values.type ?? ""} all="All types" options={GOVERNMENT_TYPES.map((type) => ({ value: type.id, label: type.label }))} />
      {kinds ? (<FilterSelect label="Function" id={`${idPrefix}-kind`} name="kind" defaultValue={values.kind ?? ""} all="Any function" options={kinds.map((kind) => ({ value: kind, label: kind }))} />) : null}
      <Button variant="primary" type="submit">Search</Button></form>); }
function CouncilLine({ council }: { council: NonNullable<Government["council"]>; }) { return (<p> <span className="muted">Council offices:</span>{" "}
      {council.groups.map((group) => (group.seats > 1 ? `${group.title} ×${group.seats}` : group.title)).join(" · ")}
      {council.sources[0] ? (<>{" "}<ExtLink href={council.sources[0]} label={`council source, ${council.sources.length} ${council.sources.length === 1 ? "page" : "pages"}`}>Source</ExtLink></>) : null}</p>); }
function GovernmentCard({ item }: { item: Government; }) { const typeLabel = GOVERNMENT_TYPES.find((type) => type.id === item.type)?.label ?? ""; return (<li className="grid gap-3 md:grid-cols-2">
      <div className="flex items-start justify-between gap-2"> <h3>{item.name}</h3>
        <p className="muted">{[typeLabel, item.kind, item.county].filter(Boolean).join(" · ")}{item.dormant ? <span className="ml-2 p-3 rounded-ui font-bold"> · Dormant</span> : null}</p> </div> <div>
        {item.parent ? <p>Part of {item.parent}</p> : null} {item.body ? (<p><span className="muted">Governing body:</span> {item.body}</p>) : null} {item.council ? <CouncilLine council={item.council} /> : null} </div>
      {item.website ? (<p className="mt-auto pt-2"><ExtLink href={item.website} icon>{websiteLabel(item.website)}</ExtLink></p>) : null}</li>); }
export function GovernmentList({ page }: { page: GovernmentPage; }) { return (<ul className="ruled-l" role="list">{page.items.map((item) => (<GovernmentCard key={item.id} item={item} />))}</ul>); }
export function GovernmentPager({ code, page, query }: { code: string; page: GovernmentPage; query: { q?: string; county?: string; type?: string; kind?: string; }; }) { if (page.pages <= 1) return null;
  return (<nav className="flex items-center justify-between gap-3 mt-6" aria-label="Pages of local governments">
      {page.page > 1 ? (<Button variant="secondary" size="sm" href={governmentsHref(code, { ...query, page: page.page - 1 })} rel="prev"><Icon name="left" size="sm" />Previous</Button>) : (<Button variant="secondary" size="sm" aria-disabled="true" disabled><Icon name="left" size="sm" />Previous</Button>)}
      <p aria-live="polite">Page {number.format(page.page)} of {number.format(page.pages)}</p>
      {page.page < page.pages ? (<Button variant="secondary" size="sm" href={governmentsHref(code, { ...query, page: page.page + 1 })} rel="next">Next<Icon name="right" size="sm" /></Button>) : (<Button variant="secondary" size="sm" aria-disabled="true" disabled>Next<Icon name="right" size="sm" /></Button>)}</nav>); }
export function CountyBoardPanel({ board, county, body }: { board: CountyBoard | null; county: string; body: Government | null; }) { return (<section className="mt-6 p-3 rounded-none" aria-label={`${county} county board`}>
      <h3>{county} board</h3> {body?.body ? (<p><span className="muted">Governing body:</span> {body.body}{body.basis ? <span className="muted"> (basis: {body.basis})</span> : null}</p>) : null} {board ? (<>
          <ul role="list" className="grid md:grid-cols-2 gap-3 my-4">
            {board.offices.map((office) => (<li key={`${office.title}-${office.method}`}>{office.title} {office.seats > 1 ? `×${office.seats}` : ""} <span className="muted">({office.method})</span></li>))} </ul>
          <SourceFooter>Board offices:{" "}<ExtLink href="https://whogoverns.org/data" icon>WhoGoverns</ExtLink>{" "}(CC0). Coverage varies by county.</SourceFooter>
        </>) : (<p>No county board offices are reported for this county in our records.</p>)}</section>); }
export async function LocalGovernmentsSection({ code, stateName, headingId = "h-lg", headingLevel = 2 }: { code: string; stateName: string; headingId?: string; headingLevel?: 2 | 3; }) {
  const summary = governmentSummary(code); const loading = loadGovernments(code);
  if (!summary || !loading) { return (<Section id="local-governments" headingId={headingId} title="Local governments" className={sectionClasses}><p>The local government directory for {stateName} is missing from our records.</p></Section>); }
  const state: LoadedState = await loading; const Heading = headingLevel === 2 ? "h2" : "h3"; const boards = summary.countiesWithBoardOffices;
  return (<section className={sectionClasses} aria-labelledby={headingId} id="local-governments"> <div className="sec-head">
        <div><Heading id={headingId} className={sectionTitleClasses}>Local governments</Heading><p className="sec-sub">{number.format(summary.total)} governments and school systems in {stateName}, from the Census Bureau.</p></div>
        <Link className="viewall" href={governmentsHref(code)}>Browse all {number.format(summary.total)}<Icon name="right" size="sm" /></Link> </div>
      <ul className={lgTypesClasses} role="list">{summary.byType.map((type) => (<li key={type.id}><Link className="grid gap-1 py-2" href={governmentsHref(code, { type: type.id })}><strong>{number.format(type.count)}</strong><span>{type.plural}</span></Link></li>))}</ul>
      <GovernmentFilters code={code} counties={countyNames(state)} values={{}} idPrefix={`lg-${code.toLowerCase()}-${headingId}`} /> <p className="mt-4 muted">
        {boards > 0 ? `County board offices are reported for ${number.format(boards)} of ${number.format(summary.counties)} counties. ` : `County board offices are not in our records for ${stateName} yet. `}
        {summary.unitsWithCouncilOffices > 0 ? `Council offices are listed for ${number.format(summary.unitsWithCouncilOffices)} cities, towns and townships.` : `Council offices are not in our records for ${stateName} yet.`}
      </p> <GovernmentSourceLine /></section>); }
export type { GovernmentType };
export async function CountyGovernmentsSection({ code, countyName, stateName }: { code: string; countyName: string; stateName: string; }) { const loading = loadGovernments(code); if (!loading) return null;
  const state = await loading; const county = state.file.counties.find((name) => name === countyName || name === `${countyName} County`); if (!county) return null; const counts = countByType(state, { county });
  const total = Object.values(counts).reduce((sum, count) => sum + count, 0); return (<section className={sectionClasses} aria-labelledby="h-lg-county"> <div className="sec-head">
        <div><h2 id="h-lg-county" className={sectionTitleClasses}>Local governments in {county}</h2><p className="sec-sub">{number.format(total)} governments and school systems in this county of {stateName}.</p></div>
        <Link className="viewall" href={governmentsHref(code, { county })}>Browse all {number.format(total)}<Icon name="right" size="sm" /></Link> </div>
      <ul className={lgTypesClasses} role="list">{GOVERNMENT_TYPES.map((type) => (<li key={type.id}><Link className="grid gap-1 py-2" href={governmentsHref(code, { county, type: type.id })}><strong>{number.format(counts[type.id])}</strong><span>{type.plural}</span></Link></li>))}</ul>
      <CountyBoardPanel board={countyBoard(state, county)} county={county} body={countyGovernment(state, county)} /> <GovernmentSourceLine /></section>); }
const sectionClasses = "sec";
const lgTypesClasses = "grid gap-3 sm:grid-cols-2 lg:grid-cols-5 my-4";
