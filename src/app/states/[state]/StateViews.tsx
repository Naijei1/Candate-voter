import { SectionHead, ViewAll } from "@/components/blocks";
import { Icon, TextLink, Crumbs, NextNote } from "@/components/ui"; import { PageHeader, StatGrid, wrapperClasses, Section, sectionClasses, SourceFooter } from "@/components/layout";
import { KY_ELECTION_CALENDAR as calendar, KY_BALLOT_SOURCES, federalRecordsFor, allRaces, type FederalRecords, type RaceView } from "@/lib/view"; import { FollowButton } from "@/components/tv/client/Follow";
import { CountyPicker, DistrictPicker, SenateMap, CountyJump } from "@/components/tv/client/StatePickers"; import { ReportButton } from "@/components/tv/client/Report";
import { Tabs } from "@/components/tv/client/Tabs";
import { ExtLink } from "@/components/tv/ExtLink";
import { SourceText } from "@/components/tv/SourceText";
import { WhereToVote } from "@/components/tv/WhereToVote";
import { RaceCards, RaceRow, candidateCount, counted, DelegationList, FederalRaces, NewsSources, LocalGovernmentsSection } from "@/components/tv/RaceCard";
import { PersonPortrait } from "@/components/tv/PersonPortrait";
import { photoForOffice } from "@/lib/photos";
import { CoveredRecords } from "./CoveredRecords";
import { FilingsFallback } from "@/components/tv/FilingsFallback";
import { dayLabel, longDayLabel, ELECTION_OFFICE_SOURCE, type FederalStateConfig, type FullStateConfig, countySlug, newsDirectory } from "@/lib/model"; import { countyRegions, stateMap, outlineMap } from "@/lib/geo"; import { LOCAL_CATEGORIES, localOffices, delegationFor, governorOf, GOVERNORS_AS_OF, hasGovernorRecord } from "@/lib/officials";

type CalendarRow = { label: string; date: string; sourceUrl: string; sourceName: string; };
function StateTitle({ code, name, title = name }: { code: string; name: string; title?: string; }) { return (<div className="flex flex-wrap items-center justify-between gap-4 mt-4"><div className="flex items-center gap-4 min-w-0"><PageHeader title={title} /></div><FollowButton type="jurisdiction" id={`state-${code}`} name={name} /></div>); }
function Stats({ items }: { items: Array<[string, string | number]>; }) { return <StatGrid columns={3} stats={items.map(([label, value]) => ({ label, value }))} />; }
function StateFacts({ state }: { state: FederalStateConfig }) {
  const governor = governorOf(state.code);
  const known = hasGovernorRecord(governor) ? governor : null;
  const since = known?.inOfficeSince ?? known?.termStart;
  return (
    <dl className="frame st-facts mt-4">
      {known ? (
        <div id="governor">
          <dt>Governor</dt>
          <dd>
            <div className="inline-flex items-start gap-3"><PersonPortrait name={known.name} photo={photoForOffice(`gov-${state.code}`, known.name)} credit /><div><b>{known.name}</b> ({known.party})
            {since ? `, in office since ${dayLabel(since)}` : ""}.
            <span className="st-src">
              Source:{" "}
              <ExtLink href={known.sources[0]?.url ?? "https://www.nga.org/governors/"} icon>
                National Governors Association
              </ExtLink>
              , checked {dayLabel(GOVERNORS_AS_OF)}.
            </span></div></div>
          </dd>
        </div>
      ) : null}
      <div>
        <dt>District lines</dt>
        <dd><ExtLink href="https://www2.census.gov/programs-surveys/decennial/rdo/mapping-files/2027/120-congressional-district-befs/cd120.zip" icon>Lines for the 2026 elections, U.S. Census Bureau</ExtLink></dd>
      </div>
      <div>
        <dt>Where to vote</dt>
        <dd><SourceText href={state.voterInfo.href}>{state.voterInfo.label}</SourceText></dd>
      </div>
    </dl>
  );
}
function SetHead({ id, race }: { id: string; race: RaceView; }) { return (<SectionHead id={id} title={<>Candidates for {race.office === "senate" ? race.title : race.title.replace("U.S. ", "")}</>} sub={race.subtitle} action={<ViewAll href={`/races/${race.raceId}`}>Race page</ViewAll>} />); }
export function CoveredState({ state }: { state: FullStateConfig; }) {
  const map = stateMap(state.code); const races = allRaces(state); const senate = races.find((race) => race.office === "senate") ?? null; const house = races.filter((race) => race.office === "house");
  const houseCount = house.reduce((sum, race) => sum + race.people.length, 0); const rows = calendar as CalendarRow[]; const general = state.generalElection; const generalShort = dayLabel(general).replace(/, \d{4}$/, ""); const split = map.counties.filter((county) => county.districts.length > 1).length;
  const compact = new Set<string>(state.mapHints.compactLabelDistricts); const filingSource = (<ExtLink href={state.filings.href} icon>{state.filings.name} filings</ExtLink>); const statewide = (<div className="grid md:grid-cols-2 gap-10 mt-2"> <div>
    <SenateMap map={countyRegions(state.code)} />
    <Stats items={[["Senate seat on the ballot", senate ? 1 : 0], ["Candidates", senate?.people.length ?? 0], [`General election, ${state.cycle}`, generalShort],]} /> </div>
    <div>{senate ? (<div className={sectionClasses}><SetHead id="h-sen" race={senate} /><RaceCards race={senate} /></div>) : (<p className="missing-record">No Senate race on the ballot this year.</p>)}</div></div>); const statewidePanel = (<> {statewide}
      <SourceFooter source>{filingSource}{KY_BALLOT_SOURCES.slice(1).map((source) => (<span key={source.url}>;{" "}<ExtLink href={source.url} icon>{source.name === "Clerk of the House" ? "Clerk of the House nominations" : source.name}</ExtLink></span>))}</SourceFooter> <div className={sectionClasses}>
        <SectionHead id="h-hs" title={<>U.S. House races</>} sub={<>Your district decides which one is on your ballot.</>} action={<ViewAll href={`/states/${state.slug}?view=congressional`}>View All</ViewAll>} /> <div className="flex flex-col rounded-none overflow-hidden">{house.map((race) => (<RaceRow key={race.raceId} race={race} />))}</div></div> </>);
  const congressional = (<DistrictPicker headed postal={state.code} viewBox={map.districtViewBox} title={`${state.name}’s ${map.districts.length} congressional districts`} districts={map.districts.map((district) => { const race = house.find((item) => item.district === district.code); return { ...district, featured: !!race?.people.length, small: compact.has(district.code), href: race ? `/races/${race.raceId}` : "#", label: `House District ${district.number}, ${candidateCount(race?.people.length ?? 0)}`, }; })} sets={Object.fromEntries(house.map((race) => [race.district ?? race.raceId, <><SetHead id={`h-d${Number(race.district)}`} race={race} /><RaceCards race={race} /></>,]),)} after={
    <> <Stats items={[["House seats on the ballot", house.length], ["Candidates", houseCount], [`General election, ${state.cycle}`, generalShort],]} />
      <SourceFooter source>{filingSource}{map.districtSource ? (<>;{" "}<ExtLink href={map.districtSource} icon>Census Bureau district files</ExtLink></>) : null}</SourceFooter> </>} />); const initial = map.counties.find((county) => county.name === "Fayette")?.fips ?? map.counties[0]?.fips ?? "";
  const county = (<CountyPicker viewBox={map.viewBox} counties={map.counties.map(({ fips, name, d, x, y, districts, clerk, clerkUrl }) => ({ fips, name, d, x, y, districts, clerk, clerkUrl }))} initial={initial} statewide={senate ? <RaceRow race={senate} /> : null} rows={Object.fromEntries(house.map((race) => [String(Number(race.district)), <RaceRow key={race.raceId} race={race} />]))} after={<Stats items={[["Counties", map.counties.length], ["Split between two districts", split], [`General election, ${state.cycle}`, generalShort],]} />}
  />); const local = localOffices(state.code); const localPanel = (<div className="sec" id="local"> <SectionHead id="h-local" title={<>Local races</>} sub={<>The offices {state.name} voters elect close to home. Pick a county for its local page and county clerk.</>} action={<ViewAll href="/local">All local offices</ViewAll>} /> <CountyJump counties={map.counties.map((row) => ({ name: row.name, slug: countySlug(row.name) }))} initial={countySlug("Fayette")} /> <ul className="office-cats grid md:grid-cols-2 gap-3 mt-5" role="list">
      {LOCAL_CATEGORIES.map((category) => {
        const offices = (local?.offices ?? []).filter((office) => office.category === category.id && !office.onlyCounty); if (offices.length === 0) return null;
        return (<li key={category.id}><h3>{category.label}</h3><p>{offices.map((office) => office.name).join(" · ")}</p></li>);
      })} </ul> <NextNote>Official county clerk ballots, with everyone running.</NextNote>
    <LocalGovernmentsSection code={state.code} stateName={state.name} headingId="h-lg-ky" headingLevel={3} /></div>); return (<> <div className={`${wrapperClasses} page-root`}> <Crumbs items={[{ href: "/", label: "Home" }, { href: "/states", label: "States" }, { label: `All ${state.name} races` }]} />
      <StateTitle code={state.code} name={state.name} title={`All ${state.name} races`} />
      <WhereToVote className="mt-4" state={state} />
      <div id="races"><Tabs label="Map level" param="view" listClass="seg" tabs={[{ id: "statewide", label: "Statewide", panel: statewidePanel }, { id: "congressional", label: "Congressional", panel: congressional }, { id: "county", label: "County", panel: county }, { id: "local", label: "Local", panel: localPanel },]} /></div>
      <section className={sectionClasses} id="dates" aria-labelledby="h-dates"> <SectionHead id="h-dates" title={<>Key dates</>} />
        <ol>{rows.map((row) => (<li key={row.label} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 py-2.5 border-b border-white/[0.06]"><time className="font-medium text-(--ink)" dateTime={row.date}>{longDayLabel(row.date)}</time><span className="text-(--ink-2)">{row.label}</span></li>))}</ol> <SourceFooter> Source:{" "}
          {[...new Map(rows.map((row) => [row.sourceUrl, row])).values()].map((row, index) => (<span key={row.sourceUrl}>{index ? "; " : ""}<ExtLink href={row.sourceUrl} icon>{row.sourceName === "KY State Board of Elections" ? `${row.sourceName} calendar` : row.sourceName}</ExtLink></span>))}</SourceFooter>
      </section> <CoveredRecords state={state} /> <p className={pageFClasses}><ReportButton><Icon name="flag" size="sm" />Report an error</ReportButton><TextLink href="/sources#coverage">Coverage status</TextLink></p></div> </>); }
export async function FederalState({ state, records: given }: { state: FederalStateConfig; records?: FederalRecords }) {
  const code = state.code; const name = state.name; const outline = outlineMap(code); const delegation = delegationFor(code); const records = given ?? await federalRecordsFor(state);
  const local = localOffices(code); const news = newsDirectory(code); const offices = (local?.offices ?? []).filter((office) => !office.onlyCounty); return (<> <div className={`${wrapperClasses} page-root`}>
    <Crumbs items={[{ href: "/", label: "Home" }, { href: "/states", label: "States" }, { label: name }]} /> <StateTitle code={code} name={name} />
    <p className="mt-4 muted">Members of Congress, FEC filings, local offices and news for {name}.</p> <div className="grid gap-8 mt-6"> {outline.districts.length ? (<div className="relative mt-6">
      <DistrictPicker postal={code} title={name + " congressional districts"} viewBox={outline.viewBox} districts={outline.districts.map(row => {
        const race = records.status === "ok" ? records.races.find(item => item.office === "house" && item.district === row.district) : undefined;
        return { ...row, number: Number(row.district), code: row.district, label: row.district, featured: !!race?.candidates.length, href: `/races/${state.cycle}-house-${code}-${row.district}` };
      })} sets={Object.fromEntries(outline.districts.map(row => {
        const href = `/races/${state.cycle}-house-${code}-${row.district}`;
        if (records.status !== "ok") return [row.district, <div key={row.district}><TextLink href={href}>Open race</TextLink><p>Filings did not load.</p></div>];
        const race = records.races.find(item => item.office === "house" && item.district === row.district);
        return [row.district, <div key={race?.raceId ?? row.district}><TextLink href={href}>Open race</TextLink>{race?.candidates.length ? race.candidates.map(person => <div key={person.id} className="flex items-center gap-3"><PersonPortrait name={person.name} photo={person.photo} width={48} height={60} /><span>{person.name} · {person.party}</span></div>) : <p>Candidates not in our records yet.</p>}</div>];
      }))} />
    </div>) : null} <div> <Stats items={[["U.S. House districts", state.houseDistricts], [counted(delegation.senators.length, "U.S. Senator", "U.S. Senators"), delegation.senators.length], [`General election, ${state.cycle}`, dayLabel(state.generalElection).replace(/, \d{4}$/, "")],]} />
        <StateFacts state={state} /></div> </div> <div id="incoming" /> <DelegationList delegation={delegation} stateName={name} />
    <FederalRaces records={records} stateName={name} cycle={state.cycle} fallback={<FilingsFallback state={state} />} /> <section className="sec" aria-labelledby="h-local" id="local">
      <SectionHead id="h-local" title={<>Local offices</>} sub={<>The offices {name} voters elect close to home.</>} />
      {offices.length ? (<ul className="office-cats grid md:grid-cols-2 gap-3 mt-5" role="list"> {LOCAL_CATEGORIES.map((category) => {
        const rows = offices.filter((office) => office.category === category.id); if (rows.length === 0) return null;
        return (<li key={category.id}><h3>{category.label}</h3><p>{rows.map((office) => office.name).join(" · ")}</p></li>);
      })} </ul>) : (<p>The local office list for {name} is missing from our records.</p>)}
      <NextNote>The certified {name} ballot from the state election office, and county clerk ballots with everyone running.</NextNote> </section> <LocalGovernmentsSection code={code} stateName={name} /> {news ? (<div id="news"><NewsSources directory={news} /></div>) : null}
    <Section grouped headingId="h-official" title="Official election office" > <p><SourceText href={state.electionOffice.href}>{state.electionOffice.label}</SourceText></p>
      <SourceFooter source><SourceText href={ELECTION_OFFICE_SOURCE.href}>{ELECTION_OFFICE_SOURCE.name}</SourceText></SourceFooter> </Section>
    <p className={pageFClasses}><ReportButton><Icon name="flag" size="sm" />Report an error</ReportButton><TextLink href="/sources#coverage">Coverage status</TextLink></p></div> </>); }
 const pageFClasses = "page-f";
