import { TextLink } from "@/components/ui/TextLink";
import { wrapperClasses } from "@/components/page/PageShell";
import { Section, sectionClasses, sectionTitleClasses } from "@/components/page/Section";
import { SourceFooter } from "@/components/page/SourceFooter";
import { buttonClass } from "@/components/ui";
import Link from "next/link";
import calendar from "../../../../data/ky-election-calendar.json";
import { FollowButton } from "@/components/tv/client/Follow";
import { CountyPicker, DistrictPicker, ZoomBox } from "@/components/tv/client/Maps";
import { ReportButton } from "@/components/tv/client/Report";
import { Tabs } from "@/components/tv/client/Tabs";
import { Crumbs, NextNote } from "@/components/ui/Guide";
import { ExtLink } from "@/components/tv/ExtLink";
import { Icon } from "@/components/ui/Icon";
import { RaceCards, RaceRow, candidateCount } from "@/components/tv/RaceCard";
import { ElectionStatus } from "@/components/tv/Status";
import { KY_BALLOT_SOURCES } from "@/lib/site/ky-ballot";
import { dayLabel, longDayLabel } from "@/lib/format";
import { stateMap } from "@/lib/geo/state-maps";
import { outlineMap } from "@/lib/geo/uncovered";
import { CountyJump } from "@/components/tv/client/CountyJump";
import { LOCAL_CATEGORIES, countySlug, localOffices } from "@/lib/local/offices";
import { IncomingList } from "@/components/tv/Congress";
import { DelegationList, FederalRaces } from "@/components/tv/Federal";
import { LocalGovernmentsSection } from "@/components/tv/LocalGovernments";
import { NewsSources } from "@/components/tv/NewsSources";
import { incomingFor } from "@/lib/congress/incoming";
import { delegationFor } from "@/lib/congress/officeholders";
import { governorOf, GOVERNORS_AS_OF, hasGovernorRecord } from "@/lib/governors/us-governors";
import { newsDirectory } from "@/lib/news/sources";
import { ELECTION_OFFICE_SOURCE, type FederalStateConfig, type FullStateConfig } from "@/lib/states";
import { federalRecordsFor } from "@/lib/tv/federal";
import { MY_RACES_CRUMB } from "@/lib/tv/nav";
import { allRaces, type RaceView } from "@/lib/tv/people";

type CalendarRow = { label: string; date: string; sourceUrl: string; sourceName: string };

function Silhouette({ viewBox, paths }: { viewBox: string; paths: string[] }) {
  return (
    <svg className="sil w-[120px] h-[56px] [fill:var(--navy-400)] flex-none" viewBox={viewBox} aria-hidden="true">
      {paths.map((d, index) => (
        <path key={index} d={d} fillRule="evenodd" />
      ))}
    </svg>
  );
}

function StateTitle({ code, name, title = name, silhouette }: { code: string; name: string; title?: string; silhouette: React.ReactNode }) {
  return (
    <div className="stitle flex items-center justify-between gap-[16px] mt-[16px]">
      <div className="sname flex items-center gap-[16px] min-w-0">
        <h1 className="t-h1 [text-wrap:balance] text-(--text) [font:700_var(--fs-5)/1.15_var(--serif)] tracking-[-.02em]">{title}</h1>
        {silhouette}
      </div>
      <FollowButton type="jurisdiction" id={`state-${code}`} name={name} />
    </div>
  );
}

function Stats({ items }: { items: Array<[string, string | number, "sm"?]> }) {
  return (
    <dl className="stats grid grid-cols-[repeat(3,_minmax(0,_1fr))] rounded-none [margin:24px_0_0] [background:none] [border:0] [padding:12px_0] gap-0 mt-[16px] [border-top:1px_solid_var(--border)] [border-bottom:1px_solid_var(--border)]">
      {items.map(([term, value, size]) => (
        <div key={term}>
          <dt>{term}</dt>
          <dd className={size}>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function SetHead({ id, race }: { id: string; race: RaceView }) {
  return (
    <div className="sec-head flex [align-items:flex-end] justify-between gap-[16px] mb-[24px]">
      <div>
        <h2 id={id} className={sectionTitleClasses}>
          Candidates for {race.office === "senate" ? race.title : race.title.replace("U.S. ", "")}
        </h2>
        {race.subtitle ? <p className="sec-sub text-(--text-muted) text-(--ink-2) mt-[6px] max-w-[64ch]">{race.subtitle}</p> : null}
      </div>
      <Link className="viewall" href={`/races/${race.raceId}`}>
        Race page
        <Icon name="right" size="sm" />
      </Link>
    </div>
  );
}

export function CoveredState({ state }: { state: FullStateConfig }) {
  const map = stateMap(state.code);
  const races = allRaces(state);
  const senate = races.find((race) => race.office === "senate") ?? null;
  const house = races.filter((race) => race.office === "house");
  const houseCount = house.reduce((sum, race) => sum + race.people.length, 0);
  const rows = calendar as CalendarRow[];
  const general = state.generalElection;
  const generalShort = dayLabel(general).replace(/, \d{4}$/, "");
  const split = map.counties.filter((county) => county.districts.length > 1).length;
  const compact = new Set<string>(state.mapHints.compactLabelDistricts);
  const filingSource = (
    <ExtLink className="xl" href={state.filings.href} icon>
      {state.filings.name} filings
    </ExtLink>
  );

  const statewide = (
    <div className="sw-g grid grid-cols-[minmax(0,_5fr)_minmax(0,_7fr)] gap-[40px] [align-items:start] mt-[8px]">
      <div className="sw-l">
        <ZoomBox>
          <svg className="kymap w-full h-auto block" viewBox={map.viewBox} role="img" aria-label={`${state.name}. Every county votes in the U.S. Senate race.`}>
            {map.counties.map((county) => (
              <path key={county.fips} className="cty in" d={county.d} />
            ))}
          </svg>
        </ZoomBox>
        <div className="legend flex flex-wrap [gap:8px_24px] mt-[12px] text-[16px] text-(--ink-2) items-center">
          <span>
            <i className="sw inline-block w-[16px] h-[16px] [background:var(--map-0)] [border:1px_solid_var(--map-2)] rounded-[6px] in" />
            Votes in the U.S. Senate race: every county
          </span>
        </div>
        <Stats
          items={[
            ["Senate seat on the ballot", senate ? 1 : 0],
            ["Candidates", senate?.people.length ?? 0],
            [`General election, ${state.cycle}`, generalShort],
          ]}
        />
      </div>
      <div className="sw-r">
        {senate ? (
          <div className={sectionClasses}>
            <SetHead id="h-sen" race={senate} />
            <RaceCards race={senate} />
          </div>
        ) : (
          <p className="none text-(--ink-2) italic">No Senate race on the ballot this year.</p>
        )}
      </div>
    </div>
  );

  const statewidePanel = (
    <>
      {statewide}
      <SourceFooter>
        Source: {filingSource}
        {KY_BALLOT_SOURCES.slice(1).map((source) => (
          <span key={source.url}>
            ;{" "}
            <ExtLink className="xl" href={source.url} icon>
              {source.name === "Clerk of the House" ? "Clerk of the House nominations" : source.name}
            </ExtLink>
          </span>
        ))}
      </SourceFooter>
      <div className={sectionClasses}>
        <div className="sec-head flex [align-items:flex-end] justify-between gap-[16px] mb-[24px]">
          <div>
            <h2 id="h-hs" className={sectionTitleClasses}>
              U.S. House races
            </h2>
            <p className="sec-sub text-(--text-muted) text-(--ink-2) mt-[6px] max-w-[64ch]">Your district decides which one is on your ballot.</p>
          </div>
          <Link className="viewall" href={`/states/${state.slug}?view=congressional`}>
            View All
            <Icon name="right" size="sm" />
          </Link>
        </div>
        <div className="rlist flex flex-col [border:0] rounded-none [background:none] overflow-hidden [border-top:1px_solid_var(--border)] [border-bottom:1px_solid_var(--border)]">
          {house.map((race) => (
            <RaceRow key={race.raceId} race={race} />
          ))}
        </div>
      </div>
    </>
  );

  const congressional = (
    <DistrictPicker
      viewBox={map.districtViewBox}
      title={`${state.name}’s ${map.districts.length} congressional districts`}
      districts={map.districts.map((district) => {
        const race = house.find((item) => item.district === district.code);
        return {
          ...district,
          small: compact.has(district.code),
          href: race ? `/races/${race.raceId}` : "#",
          label: `House District ${district.number}, ${candidateCount(race?.people.length ?? 0)}`,
        };
      })}
      sets={Object.fromEntries(
        house.map((race) => [
          race.district ?? race.raceId,
          <>
            <SetHead id={`h-d${Number(race.district)}`} race={race} />
            <RaceCards race={race} />
          </>,
        ]),
      )}
      after={
        <>
          <Stats
            items={[
              ["House seats on the ballot", house.length],
              ["Candidates", houseCount],
              [`General election, ${state.cycle}`, generalShort],
            ]}
          />
          <SourceFooter>
            Source: {filingSource}
            {map.districtSource ? (
              <>
                ;{" "}
                <ExtLink className="xl" href={map.districtSource} icon>
                  Census Bureau district files
                </ExtLink>
              </>
            ) : null}
          </SourceFooter>
        </>
      }
    />
  );

  const initial = map.counties.find((county) => county.name === "Fayette")?.fips ?? map.counties[0]?.fips ?? "";
  const county = (
    <CountyPicker
      viewBox={map.viewBox}
      counties={map.counties.map(({ fips, name, d, districts, clerk, clerkUrl }) => ({ fips, name, d, districts, clerk, clerkUrl }))}
      initial={initial}
      statewide={senate ? <RaceRow race={senate} /> : null}
      rows={Object.fromEntries(house.map((race) => [String(Number(race.district)), <RaceRow key={race.raceId} race={race} />]))}
      after={
        <Stats
          items={[
            ["Counties", map.counties.length],
            ["Split between two districts", split],
            [`General election, ${state.cycle}`, generalShort],
          ]}
        />
      }
    />
  );

  const local = localOffices(state.code);
  const localPanel = (
    <div className="sec [margin-top:var(--sec-gap)] lv">
      <div className="sec-head flex [align-items:flex-end] justify-between gap-[16px] mb-[24px]">
        <div>
          <h2 id="h-local" className={sectionTitleClasses}>
            Local races
          </h2>
          <p className="sec-sub text-(--text-muted) text-(--ink-2) mt-[6px] max-w-[64ch]">The offices {state.name} voters elect close to home. Pick a county for its local page and county clerk.</p>
        </div>
        <Link className="viewall" href="/local">
          All local offices
          <Icon name="right" size="sm" />
        </Link>
      </div>
      <CountyJump counties={map.counties.map((row) => ({ name: row.name, slug: countySlug(row.name) }))} initial={countySlug("Fayette")} />
      <ul className={lvGClasses} role="list">
        {LOCAL_CATEGORIES.map((category) => {
          const offices = (local?.offices ?? []).filter((office) => office.category === category.id && !office.onlyCounty);
          if (offices.length === 0) return null;
          return (
            <li key={category.id}>
              <h3>{category.label}</h3>
              <p>{offices.map((office) => office.name).join(" · ")}</p>
            </li>
          );
        })}
      </ul>
      <NextNote>Official county clerk ballots, with everyone running.</NextNote>
      <LocalGovernmentsSection code={state.code} stateName={state.name} headingId="h-lg-ky" headingLevel={3} />
    </div>
  );

  return (
    <>
      <div className={wrapperClasses}>
        <Crumbs items={[{ href: "/", label: "Home" }, MY_RACES_CRUMB, { label: `All ${state.name} races` }]} />
        <StateTitle code={state.code} name={state.name} title={`All ${state.name} races`} silhouette={<Silhouette viewBox={map.districtViewBox} paths={map.districts.map((district) => district.d)} />} />
        <ElectionStatus />
        <Tabs
          label="Map level"
          param="view"
          listClass="seg"
          tabs={[
            { id: "statewide", label: "Statewide", panel: statewidePanel },
            { id: "congressional", label: "Congressional", panel: congressional },
            { id: "county", label: "County", panel: county },
            { id: "local", label: "Local", panel: localPanel },
          ]}
        />
        <section className={sectionClasses} id="dates" aria-labelledby="h-dates">
          <div className="sec-head flex [align-items:flex-end] justify-between gap-[16px] mb-[24px]">
            <div>
              <h2 id="h-dates" className={sectionTitleClasses}>
                Key dates
              </h2>
            </div>
            <ExtLink className="viewall" href={state.results.official.href}>
              See official results
            </ExtLink>
          </div>
          <ol className="dates [border-top:1px_solid_var(--line)] max-w-[none]">
            {rows.map((row) => (
              <li key={row.label}>
                <time dateTime={row.date}>{longDayLabel(row.date)}</time>
                <span>{row.label}</span>
              </li>
            ))}
          </ol>
          <SourceFooter>
            Source:{" "}
            {[...new Map(rows.map((row) => [row.sourceUrl, row])).values()].map((row, index) => (
              <span key={row.sourceUrl}>
                {index ? "; " : ""}
                <ExtLink className="xl" href={row.sourceUrl} icon>
                  {row.sourceName === "KY State Board of Elections" ? `${row.sourceName} calendar` : row.sourceName}
                </ExtLink>
              </span>
            ))}
          </SourceFooter>
        </section>
        <p className={pageFClasses}>
          <ReportButton>
            <Icon name="flag" size="sm" />
            Report an error
          </ReportButton>
          <TextLink href="/sources#coverage">Coverage status</TextLink>
        </p>
      </div>
    </>
  );
}

export async function FederalState({ state }: { state: FederalStateConfig }) {
  const code = state.code;
  const name = state.name;
  const outline = outlineMap(code);
  const delegation = delegationFor(code);
  const governor = governorOf(code);
  const records = await federalRecordsFor(state);
  const local = localOffices(code);
  const news = newsDirectory(code);
  const offices = (local?.offices ?? []).filter((office) => !office.onlyCounty);
  return (
    <>
      <div className={wrapperClasses}>
        <Crumbs items={[{ href: "/", label: "Home" }, { href: "/states", label: "States" }, { label: name }]} />
        <StateTitle code={code} name={name} silhouette={outline.districts.length ? <Silhouette viewBox={outline.viewBox} paths={outline.districts.map((district) => district.d)} /> : null} />
        <p className="mt-[16px] text-[18px] text-(--ink-2)">
          Members of Congress, FEC filings, local offices and news for {name}.
        </p>
        <div className={outline.districts.length ? "st-top grid grid-cols-[minmax(0,_7fr)_minmax(0,_5fr)] [gap:24px_48px] [align-items:start] mt-[24px]" : "st-top grid grid-cols-[minmax(0,_7fr)_minmax(0,_5fr)] [gap:24px_48px] [align-items:start] mt-[24px] solo"}>
          {outline.districts.length ? (
          <div className="mapbox relative mt-[24px] plain">
            <svg
              className="ohmap max-h-[480px] block w-full max-w-[760px] m-0"
              preserveAspectRatio="xMinYMin meet"
              viewBox={outline.viewBox}
              role="img"
              aria-label={`${name}’s ${outline.count === 1 ? "at-large district" : `${outline.count} congressional districts`}, outlines only`}
            >
              {outline.districts.map((district) => (
                <g key={district.district}>
                  <path d={district.d} fillRule="evenodd" />
                  {outline.count > 1 ? (
                    <text x={district.labelX} y={district.labelY}>
                      {Number(district.district)}
                    </text>
                  ) : null}
                </g>
              ))}
            </svg>
          </div>
        ) : null}
          <div className="st-side">
        <Stats items={[
          ["U.S. House districts", state.houseDistricts],
          ["U.S. Senators", delegation.senators.length],
          [`General election, ${state.cycle}`, dayLabel(state.generalElection).replace(/, \d{4}$/, ""), "sm"],
        ]} />
        {hasGovernorRecord(governor) ? (
          <SourceFooter id="governor">
            Governor: <b>{governor.name}</b> ({governor.party}), in office since {dayLabel(governor.inOfficeSince ?? governor.termStart ?? GOVERNORS_AS_OF)}. Source:{" "}
            <ExtLink className="xl" href={governor.sources[0]?.url ?? "https://www.nga.org/governors/"} icon>
              National Governors Association
            </ExtLink>
            , checked {dayLabel(GOVERNORS_AS_OF)}.
          </SourceFooter>
        ) : null}
        <SourceFooter>
          District lines:{" "}
          <ExtLink className="xl" href="https://www.census.gov/geographies/mapping-files/time-series/geo/cartographic-boundary.html" icon>
            U.S. Census Bureau
          </ExtLink>
        </SourceFooter>
        <p>
          <ExtLink className={buttonClass({variant:"ghost",size:"sm"})} href={state.voterInfo.href} icon>
            Where to vote: {state.voterInfo.label}
          </ExtLink>
        </p>
          </div>
        </div>

        <DelegationList delegation={delegation} stateName={name} />
        <IncomingList delegation={incomingFor(code)} stateName={name} />
        <FederalRaces records={records} stateName={name} cycle={state.cycle} />

        <section className="sec [margin-top:var(--sec-gap)] lv" aria-labelledby="h-local" id="local">
          <div className="sec-head flex [align-items:flex-end] justify-between gap-[16px] mb-[24px]">
            <div>
              <h2 id="h-local" className={sectionTitleClasses}>
                Local offices
              </h2>
              <p className="sec-sub text-(--text-muted) text-(--ink-2) mt-[6px] max-w-[64ch]">The offices {name} voters elect close to home.</p>
            </div>
            <Link className="viewall" href="#local">
              All local offices
              <Icon name="right" size="sm" />
            </Link>
          </div>
          {offices.length ? (
            <ul className={lvGClasses} role="list">
              {LOCAL_CATEGORIES.map((category) => {
                const rows = offices.filter((office) => office.category === category.id);
                if (rows.length === 0) return null;
                return (
                  <li key={category.id}>
                    <h3>{category.label}</h3>
                    <p>{rows.map((office) => office.name).join(" · ")}</p>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="em-soon max-w-[none] [margin:6px_0_12px] text-(--text-muted) text-[16px]">The local office list for {name} is missing from our records.</p>
          )}
          <NextNote>The certified {name} ballot from the state election office, and county clerk ballots with everyone running.</NextNote>
        </section>

        <LocalGovernmentsSection code={code} stateName={name} />

        {news ? (
          <div id="news">
            <NewsSources directory={news} />
          </div>
        ) : null}

        <Section
          grouped
          headingId="h-official"
          title="Official election office"
        >
          <p>
            <ExtLink className="xl" href={state.electionOffice.href} icon>
              {state.electionOffice.label}
            </ExtLink>
          </p>
          <SourceFooter>
            Source:{" "}
            <ExtLink className="xl" href={ELECTION_OFFICE_SOURCE.href} icon>
              {ELECTION_OFFICE_SOURCE.name}
            </ExtLink>
          </SourceFooter>
        </Section>
        <p className={pageFClasses}>
          <ReportButton>
            <Icon name="flag" size="sm" />
            Report an error
          </ReportButton>
          <TextLink href="/sources#coverage">Coverage status</TextLink>
        </p>
      </div>
    </>
  );
}

const lvGClasses = "lv-g grid grid-cols-[repeat(auto-fit,_minmax(220px,_1fr))] gap-[12px] mt-[20px]";

const pageFClasses = "page-f flex flex-wrap [gap:8px_24px] items-center mt-[48px] pt-[24px] [border-top:1px_solid_var(--line)]";
