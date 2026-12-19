import { buttonClass, Icon } from "@/components/ui"; import { PageHeader, StatGrid, wrapperClasses, Section, sectionClasses, sectionTitleClasses, SourceFooter } from "@/components/page";
import { TextLink, NavigationLink as Link } from "@/components/ui/TextLink"; import calendar from "../../../../data/ky-election-calendar.json"; import { FollowButton } from "@/components/tv/client/Follow";
import { CountyPicker, DistrictPicker, SenateMap, CountyJump } from "@/components/tv/client/Maps"; import { ReportButton } from "@/components/tv/client/Report";
import { Tabs } from "@/components/tv/client/Guide"; import { Crumbs, NextNote } from "@/components/ui/Guide"; import { ExtLink } from "@/components/tv/ExtLink";
import { RaceCards, RaceRow, candidateCount, ElectionStatus, DelegationList, FederalRaces } from "@/components/tv/RaceCard"; import { KY_BALLOT_SOURCES, federalRecordsFor, allRaces, type RaceView } from "@/lib/view";
import { dayLabel, longDayLabel, ELECTION_OFFICE_SOURCE, type FederalStateConfig, type FullStateConfig } from "@/lib/model"; import { countyRegions, stateMap, outlineMap } from "@/lib/geo"; import { LOCAL_CATEGORIES, localOffices } from "@/lib/local";
import { countySlug, newsDirectory, MY_RACES_CRUMB } from "@/lib/site"; import { IncomingList, NewsSources } from "@/components/tv/Congress"; import { LocalGovernmentsSection } from "@/components/tv/LocalGovernments";
import { incomingFor, delegationFor, governorOf, GOVERNORS_AS_OF, hasGovernorRecord } from "@/lib/officials";

type CalendarRow = { label: string; date: string; sourceUrl: string; sourceName: string; };
function StateTitle({ code, name, title = name }: { code: string; name: string; title?: string; }) { return (<div className="flex flex-wrap items-center justify-between gap-4 mt-4"><div className="flex items-center gap-4 min-w-0"><PageHeader title={title} /></div><FollowButton type="jurisdiction" id={`state-${code}`} name={name} /></div>); }
function Stats({ items }: { items: Array<[string, string | number]>; }) { return <StatGrid columns={3} stats={items.map(([label, value]) => ({ label, value }))} />; }
function SetHead({ id, race }: { id: string; race: RaceView; }) {
  return (<div className="sec-head">
    <div><h2 id={id} className={sectionTitleClasses}>Candidates for {race.office === "senate" ? race.title : race.title.replace("U.S. ", "")}</h2>{race.subtitle ? <p className="sec-sub">{race.subtitle}</p> : null}</div>
    <Link className="viewall" href={`/races/${race.raceId}`}>Race page<Icon name="right" size="sm" /></Link></div>);
}
export function CoveredState({ state }: { state: FullStateConfig; }) {
  const map = stateMap(state.code); const races = allRaces(state); const senate = races.find((race) => race.office === "senate") ?? null; const house = races.filter((race) => race.office === "house");
  const houseCount = house.reduce((sum, race) => sum + race.people.length, 0); const rows = calendar as CalendarRow[]; const general = state.generalElection; const generalShort = dayLabel(general).replace(/, \d{4}$/, ""); const split = map.counties.filter((county) => county.districts.length > 1).length;
  const compact = new Set<string>(state.mapHints.compactLabelDistricts); const filingSource = (<ExtLink href={state.filings.href} icon>{state.filings.name} filings</ExtLink>); const statewide = (<div className="grid md:grid-cols-2 gap-10 mt-2"> <div>
    <SenateMap map={countyRegions(state.code)} />
    <Stats items={[["Senate seat on the ballot", senate ? 1 : 0], ["Candidates", senate?.people.length ?? 0], [`General election, ${state.cycle}`, generalShort],]} /> </div>
    <div>{senate ? (<div className={sectionClasses}><SetHead id="h-sen" race={senate} /><RaceCards race={senate} /></div>) : (<p className="missing-record">No Senate race on the ballot this year.</p>)}</div></div>); const statewidePanel = (<> {statewide}
      <SourceFooter>Source: {filingSource}{KY_BALLOT_SOURCES.slice(1).map((source) => (<span key={source.url}>;{" "}<ExtLink href={source.url} icon>{source.name === "Clerk of the House" ? "Clerk of the House nominations" : source.name}</ExtLink></span>))}</SourceFooter> <div className={sectionClasses}>
        <div className="sec-head"> <div><h2 id="h-hs" className={sectionTitleClasses}>U.S. House races</h2><p className="sec-sub">Your district decides which one is on your ballot.</p></div>
          <Link className="viewall" href={`/states/${state.slug}?view=congressional`}>View All<Icon name="right" size="sm" /></Link> </div> <div className="flex flex-col rounded-none overflow-hidden">{house.map((race) => (<RaceRow key={race.raceId} race={race} />))}</div></div> </>);
  const congressional = (<DistrictPicker postal={state.code} viewBox={map.districtViewBox} title={`${state.name}’s ${map.districts.length} congressional districts`} districts={map.districts.map((district) => { const race = house.find((item) => item.district === district.code); return { ...district, featured: !!race?.people.length, small: compact.has(district.code), href: race ? `/races/${race.raceId}` : "#", label: `House District ${district.number}, ${candidateCount(race?.people.length ?? 0)}`, }; })} sets={Object.fromEntries(house.map((race) => [race.district ?? race.raceId, <><SetHead id={`h-d${Number(race.district)}`} race={race} /><RaceCards race={race} /></>,]),)} after={
    <> <Stats items={[["House seats on the ballot", house.length], ["Candidates", houseCount], [`General election, ${state.cycle}`, generalShort],]} />
      <SourceFooter>Source: {filingSource}{map.districtSource ? (<>;{" "}<ExtLink href={map.districtSource} icon>Census Bureau district files</ExtLink></>) : null}</SourceFooter> </>} />); const initial = map.counties.find((county) => county.name === "Fayette")?.fips ?? map.counties[0]?.fips ?? "";
  const county = (<CountyPicker viewBox={map.viewBox} counties={map.counties.map(({ fips, name, d, x, y, districts, clerk, clerkUrl }) => ({ fips, name, d, x, y, districts, clerk, clerkUrl }))} initial={initial} statewide={senate ? <RaceRow race={senate} /> : null} rows={Object.fromEntries(house.map((race) => [String(Number(race.district)), <RaceRow key={race.raceId} race={race} />]))} after={<Stats items={[["Counties", map.counties.length], ["Split between two districts", split], [`General election, ${state.cycle}`, generalShort],]} />}
  />); const local = localOffices(state.code); const localPanel = (<div className="sec"> <div className="sec-head">
    <div><h2 id="h-local" className={sectionTitleClasses}>Local races</h2><p className="sec-sub">The offices {state.name} voters elect close to home. Pick a county for its local page and county clerk.</p></div>
    <Link className="viewall" href="/local">All local offices<Icon name="right" size="sm" /></Link> </div> <CountyJump counties={map.counties.map((row) => ({ name: row.name, slug: countySlug(row.name) }))} initial={countySlug("Fayette")} /> <ul className={lvGClasses} role="list">
      {LOCAL_CATEGORIES.map((category) => {
        const offices = (local?.offices ?? []).filter((office) => office.category === category.id && !office.onlyCounty); if (offices.length === 0) return null;
        return (<li key={category.id}><h3>{category.label}</h3><p>{offices.map((office) => office.name).join(" · ")}</p></li>);
      })} </ul> <NextNote>Official county clerk ballots, with everyone running.</NextNote>
    <LocalGovernmentsSection code={state.code} stateName={state.name} headingId="h-lg-ky" headingLevel={3} /></div>); return (<> <div className={`${wrapperClasses} page-root`}> <Crumbs items={[{ href: "/", label: "Home" }, MY_RACES_CRUMB, { label: `All ${state.name} races` }]} />
      <StateTitle code={state.code} name={state.name} title={`All ${state.name} races`} /> <ElectionStatus />
      <Tabs label="Map level" param="view" listClass="seg" tabs={[{ id: "statewide", label: "Statewide", panel: statewidePanel }, { id: "congressional", label: "Congressional", panel: congressional }, { id: "county", label: "County", panel: county }, { id: "local", label: "Local", panel: localPanel },]} />
      <section className={sectionClasses} id="dates" aria-labelledby="h-dates"> <div className="sec-head"><div><h2 id="h-dates" className={sectionTitleClasses}>Key dates</h2></div><ExtLink className="viewall" href={state.results.official.href}>See official results</ExtLink></div>
        <ol>{rows.map((row) => (<li key={row.label} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 py-2.5 border-b border-white/[0.06]"><time className="font-medium text-(--ink)" dateTime={row.date}>{longDayLabel(row.date)}</time><span className="text-(--ink-2)">{row.label}</span></li>))}</ol> <SourceFooter> Source:{" "}
          {[...new Map(rows.map((row) => [row.sourceUrl, row])).values()].map((row, index) => (<span key={row.sourceUrl}>{index ? "; " : ""}<ExtLink href={row.sourceUrl} icon>{row.sourceName === "KY State Board of Elections" ? `${row.sourceName} calendar` : row.sourceName}</ExtLink></span>))}</SourceFooter>
      </section> <p className={pageFClasses}><ReportButton><Icon name="flag" size="sm" />Report an error</ReportButton><TextLink href="/sources#coverage">Coverage status</TextLink></p></div> </>);
}
export async function FederalState({ state }: { state: FederalStateConfig; }) {
  const code = state.code; const name = state.name; const outline = outlineMap(code); const delegation = delegationFor(code); const governor = governorOf(code); const records = await federalRecordsFor(state);
  const local = localOffices(code); const news = newsDirectory(code); const offices = (local?.offices ?? []).filter((office) => !office.onlyCounty); return (<> <div className={`${wrapperClasses} page-root`}>
    <Crumbs items={[{ href: "/", label: "Home" }, { href: "/states", label: "States" }, { label: name }]} /> <StateTitle code={code} name={name} />
    <p className="mt-4 muted">Members of Congress, FEC filings, local offices and news for {name}.</p> <div className="grid gap-8 mt-6"> {outline.districts.length ? (<div className="relative mt-6">
      <DistrictPicker postal={code} title={name + " congressional districts"} viewBox={outline.viewBox} districts={outline.districts.map(row => {
        const race = records.status === "ok" ? records.races.find(item => item.office === "house" && item.district === row.district) : undefined;
        return { ...row, number: Number(row.district), code: row.district, label: row.district, featured: !!race?.candidates.length, href: race ? "/races/" + race.raceId : "/states/" + code.toLowerCase() };
      })} sets={Object.fromEntries(records.status === "ok" ? records.races.filter(row => row.office === "house").map(row => [row.district, <div key={row.raceId}><TextLink href={"/races/" + row.raceId}>Open race</TextLink>{row.candidates.length ? row.candidates.map(person => <p key={person.id}>{person.name} · {person.party}</p>) : <p>Candidates not in our records yet.</p>}</div>]) : [])} />
    </div>) : null} <div> <Stats items={[["U.S. House districts", state.houseDistricts], ["U.S. Senators", delegation.senators.length], [`General election, ${state.cycle}`, dayLabel(state.generalElection).replace(/, \d{4}$/, "")],]} />
        {hasGovernorRecord(governor) ? (<SourceFooter id="governor"> Governor: <b>{governor.name}</b> ({governor.party}), in office since {dayLabel(governor.inOfficeSince ?? governor.termStart ?? GOVERNORS_AS_OF)}. Source:{" "}
          <ExtLink href={governor.sources[0]?.url ?? "https://www.nga.org/governors/"} icon>National Governors Association</ExtLink> , checked {dayLabel(GOVERNORS_AS_OF)}. </SourceFooter>) : null}
        <SourceFooter>District lines:{" "}<ExtLink href="https://www.census.gov/geographies/mapping-files/time-series/geo/cartographic-boundary.html" icon>U.S. Census Bureau</ExtLink></SourceFooter>
        <p><ExtLink className={buttonClass({ variant: "ghost", size: "sm" })} href={state.voterInfo.href} icon>Where to vote: {state.voterInfo.label}</ExtLink></p></div> </div> <DelegationList delegation={delegation} stateName={name} /> <IncomingList delegation={incomingFor(code)} stateName={name} />
    <FederalRaces records={records} stateName={name} cycle={state.cycle} /> <section className="sec" aria-labelledby="h-local" id="local">
      <div className="sec-head"><div><h2 id="h-local" className={sectionTitleClasses}>Local offices</h2><p className="sec-sub">The offices {name} voters elect close to home.</p></div><Link className="viewall" href="#local">All local offices<Icon name="right" size="sm" /></Link></div>
      {offices.length ? (<ul className={lvGClasses} role="list"> {LOCAL_CATEGORIES.map((category) => {
        const rows = offices.filter((office) => office.category === category.id); if (rows.length === 0) return null;
        return (<li key={category.id}><h3>{category.label}</h3><p>{rows.map((office) => office.name).join(" · ")}</p></li>);
      })} </ul>) : (<p>The local office list for {name} is missing from our records.</p>)}
      <NextNote>The certified {name} ballot from the state election office, and county clerk ballots with everyone running.</NextNote> </section> <LocalGovernmentsSection code={code} stateName={name} /> {news ? (<div id="news"><NewsSources directory={news} /></div>) : null}
    <Section grouped headingId="h-official" title="Official election office" > <p><ExtLink href={state.electionOffice.href} icon>{state.electionOffice.label}</ExtLink></p>
      <SourceFooter>Source:{" "}<ExtLink href={ELECTION_OFFICE_SOURCE.href} icon>{ELECTION_OFFICE_SOURCE.name}</ExtLink></SourceFooter> </Section>
    <p className={pageFClasses}><ReportButton><Icon name="flag" size="sm" />Report an error</ReportButton><TextLink href="/sources#coverage">Coverage status</TextLink></p></div> </>);
}
const lvGClasses = "grid md:grid-cols-2 gap-3 mt-5";
const pageFClasses = "page-f";
