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
    <svg className="sil w-[120px] h-[56px] [fill:var(--navy-400)] flex-none [@media(max-width:760px)]:w-[56px] [@media(max-width:760px)]:h-[28px]" viewBox={viewBox} aria-hidden="true">
      {paths.map((d, index) => (
        <path key={index} d={d} fillRule="evenodd" />
      ))}
    </svg>
  );
}

function StateTitle({ code, name, title = name, silhouette }: { code: string; name: string; title?: string; silhouette: React.ReactNode }) {
  return (
    <div className="stitle flex items-center justify-between gap-[16px] mt-[16px] [@media(max-width:760px)]:flex-wrap [@media(max-width:760px)]:justify-between [@media(max-width:760px)]:mt-[12px] [@media(max-width:760px)]:[&_.t-h1]:text-[28px] [@media(max-width:760px)]:[&_.ui-btn]:min-h-[44px] [@media(max-width:760px)]:[&_.ui-btn]:[padding:0_14px] [@media(max-width:760px)]:[&_.ui-btn]:text-[16px] [@media(max-width:760px)]:[&_.sname]:gap-[8px] [@media(max-width:760px)]:[&_.sname]:min-w-0 [@media(min-width:761px)]:[body:has(#v-statewide)_&]:mt-[8px] [@media(max-width:760px)]:items-start [@media(max-width:760px)]:[gap:8px_16px] [@media(max-width:760px)]:[&_.sname]:[flex:1_1_100%] [@media(max-width:760px)]:[&_.ui-btn.follow]:ml-0 [@media(max-width:760px)]:[&_.follow]:ml-0">
      <div className="sname flex items-center gap-[16px] min-w-0">
        <h1 className="t-h1 [&.pt]:mt-[8px] [@media(max-width:760px)]:text-[36px] [@media(max-width:760px)]:[body:has(.chead)_&.pt]:text-[28px] [@media(max-width:760px)]:[body:has(.chead)_&.pt]:pt-[12px] [text-wrap:balance] text-(--text) [font:700_var(--fs-5)/1.15_var(--serif)] tracking-[-.02em]">{title}</h1>
        {silhouette}
      </div>
      <FollowButton type="jurisdiction" id={`state-${code}`} name={name} />
    </div>
  );
}

function Stats({ items }: { items: Array<[string, string | number, "sm"?]> }) {
  return (
    <dl className="stats grid grid-cols-[repeat(3,_minmax(0,_1fr))] rounded-none [margin:24px_0_0] [&_>_div]:flex [&_>_div]:[flex-direction:column-reverse] [&_>_div]:items-start [&_>_div]:text-left [&_dt]:mt-[4px] [&_dd]:m-0 [&_dd]:[font:700_36px/1.15_var(--serif)] [&.sm_dd]:text-[28px] [&.two]:grid-cols-[repeat(2,_minmax(0,_1fr))] [&.two]:max-w-[560px] [@media(max-width:760px)]:[padding:14px_0] [@media(max-width:760px)]:[&_dd]:text-[28px] [@media(max-width:760px)]:[&_dd.sm]:text-[22px] [@media(max-width:760px)]:[&_dt]:text-[14px] [@media(max-width:760px)]:[&_>_div]:[padding:8px_4px] [background:none] [border:0] [padding:12px_0] gap-0 mt-[16px] [&_>_div]:[background:none] [&_>_div]:[border:0] [&_>_div]:[padding:4px_12px] [&_>_div]:justify-end [&_>_div_+_div]:[border-left:1px_solid_var(--border)] [&_dd]:text-[48px] [&_dd]:font-bold [&_dd]:tracking-[-.02em] [&_dd]:tabular-nums [&_dd.sm]:text-[28px] [&_dt]:text-[14px] [&_dt]:text-(--text-muted) [&_dt]:leading-[1.25] [&_>_div]:[border-color:var(--navy-600)] [@media(max-width:760px)]:gap-[8px] [@media(max-width:760px)]:mt-[8px] [@media(max-width:760px)]:[&_>_div]:rounded-[12px] [&_>_div]:rounded-none [&_dt]:font-semibold [&_dd]:text-(--text) [border-top:1px_solid_var(--border)] [border-bottom:1px_solid_var(--border)] [&_>_div:first-child]:pl-0">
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
        {race.subtitle ? <p className="sec-sub text-(--text-muted) [@media(min-width:761px)]:text-[16px] text-(--ink-2) mt-[6px] max-w-[64ch]">{race.subtitle}</p> : null}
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
    <ExtLink className="xl [&_.ic.xs]:w-[14px] [&_.ic.xs]:h-[14px] [&_.ic.xs]:ml-[4px] [&_.ic.xs]:[vertical-align:-2px] [&_.ic.xs]:flex-none" href={state.filings.href} icon>
      {state.filings.name} filings
    </ExtLink>
  );

  const statewide = (
    <div className="sw-g [&_.mapscroll]:max-h-[400px] [@media(max-width:1000px)]:grid-cols-[minmax(0,_1fr)] [@media(max-width:1000px)]:gap-0 [@media(max-width:760px)]:[&_.mapscroll]:max-h-[200px] [@media(max-width:760px)]:[&_.zoom]:left-[4px] [@media(max-width:760px)]:[&_.zoom]:top-[4px] [@media(max-width:760px)]:[&_.legend]:hidden [@media(max-width:760px)]:[&_.kymap]:mt-0! [@media(max-width:760px)]:[body:has(#v-statewide)_&]:flex [@media(max-width:760px)]:[body:has(#v-statewide)_&]:flex-col [@media(min-width:761px)]:[body:has(#v-statewide)_&]:mt-[20px] [@media(min-width:761px)]:[body:has(#v-statewide)_&]:[align-items:start] grid grid-cols-[minmax(0,_5fr)_minmax(0,_7fr)] gap-[40px] [align-items:start] mt-[8px]">
      <div className="sw-l [@media(max-width:760px)]:[body:has(#v-statewide)_&]:[order:1] [@media(max-width:760px)]:[body:has(#v-statewide)_&]:mt-[8px] [@media(min-width:761px)]:[body:has(#v-statewide)_&_.mapbox]:mt-0">
        <ZoomBox>
          <svg className="kymap w-full h-auto block [&_a:focus-visible]:[outline:none] [&_.lbl.sm]:text-[18px] [&_.lbl.on]:[fill:var(--bg)]" viewBox={map.viewBox} role="img" aria-label={`${state.name}. Every county votes in the U.S. Senate race.`}>
            {map.counties.map((county) => (
              <path key={county.fips} className="cty in" d={county.d} />
            ))}
          </svg>
        </ZoomBox>
        <div className="legend flex flex-wrap [gap:8px_24px] mt-[12px] text-[16px] text-(--ink-2) items-center [&_span]:inline-flex [&_span]:items-center [&_span]:gap-[8px] [&_.hint]:ml-auto [@media(max-width:760px)]:[&_.hint]:ml-0">
          <span>
            <i className="sw inline-block w-[16px] h-[16px] [background:var(--map-0)] [border:1px_solid_var(--map-2)] [&.in]:[background:var(--map-1)] [&.on]:[background:#fff] [&.on]:[border-color:#fff] [&.live]:[background:var(--map-on)] [&.live]:[border-color:var(--map-on)] rounded-[6px] [&.rep]:[background:var(--map-1)] [&.rep]:[border-color:var(--border-strong)] [&.dem]:[background:var(--map-hover)] [&.dem]:[border-color:var(--border-strong)] [&.none]:[background:var(--map-0)] [&.none]:[border-color:var(--border-strong)] [&.r]:[background:var(--ramp-2)] [&.r]:[border:0] [&.s]:[background:repeating-linear-gradient(135deg,_var(--ramp-2)_0_3px,_transparent_3px_6px)] [&.s]:[box-shadow:inset_0_0_0_1px_var(--ramp-2)] [&.s]:[border:0] in" />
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
      <div className="sw-r [&_.sec]:mt-[24px] [@media(max-width:760px)]:[&_.sec]:mt-[12px] [@media(max-width:760px)]:[&_.sec-sub]:hidden [@media(max-width:760px)]:[&_.sec-head]:mb-[6px] [@media(max-width:760px)]:[body:has(#v-statewide)_&]:[order:-1] [@media(max-width:760px)]:[&_.sec-t]:text-[22px] [@media(min-width:761px)]:[body:has(#v-statewide)_&_.sec]:mt-0">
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
      <p className="src text-[16px] text-(--ink-2) mt-[16px] [&_a]:text-(--ink-2) [&_.ck]:text-(--ink) [&_.ck]:font-semibold [@media(max-width:760px)]:text-[16px] max-w-[none]">
        Source: {filingSource}
        {KY_BALLOT_SOURCES.slice(1).map((source) => (
          <span key={source.url}>
            ;{" "}
            <ExtLink className="xl [&_.ic.xs]:w-[14px] [&_.ic.xs]:h-[14px] [&_.ic.xs]:ml-[4px] [&_.ic.xs]:[vertical-align:-2px] [&_.ic.xs]:flex-none" href={source.url} icon>
              {source.name === "Clerk of the House" ? "Clerk of the House nominations" : source.name}
            </ExtLink>
          </span>
        ))}
      </p>
      <div className={sectionClasses}>
        <div className="sec-head flex [align-items:flex-end] justify-between gap-[16px] mb-[24px]">
          <div>
            <h2 id="h-hs" className={sectionTitleClasses}>
              U.S. House races
            </h2>
            <p className="sec-sub text-(--text-muted) [@media(min-width:761px)]:text-[16px] text-(--ink-2) mt-[6px] max-w-[64ch]">Your district decides which one is on your ballot.</p>
          </div>
          <Link className="viewall" href={`/states/${state.slug}?view=congressional`}>
            View All
            <Icon name="right" size="sm" />
          </Link>
        </div>
        <div className="rlist flex flex-col [border:0] rounded-none [background:none] overflow-hidden [&_>_*_+_*]:[border-top:1px_solid_var(--line)] [&_[hidden]]:hidden [&_.rrow.sr-row]:grid-cols-[48px_1fr_24px] [border-top:1px_solid_var(--border)] [border-bottom:1px_solid_var(--border)] [body:has(.crumbs,_.page-root)_&]:[border:0] [body:has(.crumbs,_.page-root)_&]:[border-top:1px_solid_var(--border)] [body:has(.crumbs,_.page-root)_&]:[border-bottom:1px_solid_var(--border)] [body:has(.crumbs,_.page-root)_&]:rounded-none [body:has(.crumbs,_.page-root)_&]:[background:none] [&_.rrow]:[padding-inline:0]">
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
          <p className="src text-[16px] text-(--ink-2) mt-[16px] [&_a]:text-(--ink-2) [&_.ck]:text-(--ink) [&_.ck]:font-semibold [@media(max-width:760px)]:text-[16px] max-w-[none]">
            Source: {filingSource}
            {map.districtSource ? (
              <>
                ;{" "}
                <ExtLink className="xl [&_.ic.xs]:w-[14px] [&_.ic.xs]:h-[14px] [&_.ic.xs]:ml-[4px] [&_.ic.xs]:[vertical-align:-2px] [&_.ic.xs]:flex-none" href={map.districtSource} icon>
                  Census Bureau district files
                </ExtLink>
              </>
            ) : null}
          </p>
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
    <div className="sec [@media(max-width:760px)]:mt-[48px] [margin-top:var(--sec-gap)] [&_.sec-head_+_.sec]:mt-[32px] [&_.sec_+_.sec]:mt-[56px] [@media(max-width:760px)]:[&_.sec-head_+_.sec]:mt-[24px] [@media(max-width:760px)]:[&_.sec_+_.sec]:mt-[40px] [@media(max-width:760px)]:[body:has(.phead)_&]:mt-[24px] lv">
      <div className="sec-head flex [align-items:flex-end] justify-between gap-[16px] mb-[24px]">
        <div>
          <h2 id="h-local" className={sectionTitleClasses}>
            Local races
          </h2>
          <p className="sec-sub text-(--text-muted) [@media(min-width:761px)]:text-[16px] text-(--ink-2) mt-[6px] max-w-[64ch]">The offices {state.name} voters elect close to home. Pick a county for its local page and county clerk.</p>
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
          <ol className="dates [border-top:1px_solid_var(--line)] [&_li]:grid [&_li]:grid-cols-[160px_1fr_auto] [&_li]:gap-[16px] [&_li]:[padding:14px_0] [&_li]:[border-bottom:1px_solid_var(--line)] [&_li]:items-baseline [&_time]:font-bold [&_time]:tabular-nums [@media(max-width:760px)]:[&_li]:grid-cols-[110px_1fr] [@media(max-width:760px)]:[&_li_>_:last-child]:[grid-column:2] max-w-[none] [&_li]:max-w-[none] [@media(min-width:761px)]:[&_li]:grid-cols-[minmax(240px,_1fr)_minmax(0,_3fr)] [@media(min-width:761px)]:[&_time]:whitespace-nowrap">
            {rows.map((row) => (
              <li key={row.label}>
                <time dateTime={row.date}>{longDayLabel(row.date)}</time>
                <span>{row.label}</span>
              </li>
            ))}
          </ol>
          <p className="src text-[16px] text-(--ink-2) mt-[16px] [&_a]:text-(--ink-2) [&_.ck]:text-(--ink) [&_.ck]:font-semibold [@media(max-width:760px)]:text-[16px] max-w-[none]">
            Source:{" "}
            {[...new Map(rows.map((row) => [row.sourceUrl, row])).values()].map((row, index) => (
              <span key={row.sourceUrl}>
                {index ? "; " : ""}
                <ExtLink className="xl [&_.ic.xs]:w-[14px] [&_.ic.xs]:h-[14px] [&_.ic.xs]:ml-[4px] [&_.ic.xs]:[vertical-align:-2px] [&_.ic.xs]:flex-none" href={row.sourceUrl} icon>
                  {row.sourceName === "KY State Board of Elections" ? `${row.sourceName} calendar` : row.sourceName}
                </ExtLink>
              </span>
            ))}
          </p>
        </section>
        <p className={pageFClasses}>
          <ReportButton>
            <Icon name="flag" size="sm" />
            Report an error
          </ReportButton>
          <Link href="/sources#coverage">Coverage status</Link>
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
        <div className={outline.districts.length ? "st-top grid grid-cols-[minmax(0,_7fr)_minmax(0,_5fr)] [gap:24px_48px] [align-items:start] mt-[24px] [&.solo]:grid-cols-[minmax(0,_1fr)] [&_.mapbox.plain]:mt-0 [&_.ohmap]:max-w-[none] [&_.ohmap]:max-h-[520px] [@media(max-width:900px)]:grid-cols-[1fr]" : "st-top grid grid-cols-[minmax(0,_7fr)_minmax(0,_5fr)] [gap:24px_48px] [align-items:start] mt-[24px] [&.solo]:grid-cols-[minmax(0,_1fr)] [&_.mapbox.plain]:mt-0 [&_.ohmap]:max-w-[none] [&_.ohmap]:max-h-[520px] [@media(max-width:900px)]:grid-cols-[1fr] solo"}>
          {outline.districts.length ? (
          <div className="mapbox relative mt-[24px] [&.plain]:mt-[24px] [@media(max-width:760px)]:mt-[8px] [&.plain]:block plain">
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
          <div className="st-side [&_.stats]:grid-cols-[1fr] [&_.stats]:m-0 [&_.stats]:[border:0] [&_.stats]:[border-top:1px_solid_var(--border)] [&_.stats]:rounded-none [&_.stats]:[background:none] [&_.stats_>_div]:[flex-direction:row-reverse] [&_.stats_>_div]:justify-end [&_.stats_>_div]:items-baseline [&_.stats_>_div]:gap-[12px] [&_.stats_>_div]:text-left [&_.stats_>_div]:[padding:12px_0] [&_.stats_>_div]:[border-bottom:1px_solid_var(--border)] [&_.stats_>_div_+_div]:[border-left:0] [&_.stats_dt]:m-0 [&_.stats_dt]:text-(--text-muted) [&_.stats_dd]:text-[28px] [&_.stats_dd]:min-w-[2.6em] [&_.stats_dd.sm]:text-[22px] [&_.src]:max-w-[none] [&_.stats]:[border-bottom:0] [&_.stats]:p-0">
        <Stats items={[
          ["U.S. House districts", state.houseDistricts],
          ["U.S. Senators", delegation.senators.length],
          [`General election, ${state.cycle}`, dayLabel(state.generalElection).replace(/, \d{4}$/, ""), "sm"],
        ]} />
        {hasGovernorRecord(governor) ? (
          <p className="src text-[16px] text-(--ink-2) mt-[16px] [&_a]:text-(--ink-2) [&_.ck]:text-(--ink) [&_.ck]:font-semibold [@media(max-width:760px)]:text-[16px] max-w-[none]" id="governor">
            Governor: <b>{governor.name}</b> ({governor.party}), in office since {dayLabel(governor.inOfficeSince ?? governor.termStart ?? GOVERNORS_AS_OF)}. Source:{" "}
            <ExtLink className="xl [&_.ic.xs]:w-[14px] [&_.ic.xs]:h-[14px] [&_.ic.xs]:ml-[4px] [&_.ic.xs]:[vertical-align:-2px] [&_.ic.xs]:flex-none" href={governor.sources[0]?.url ?? "https://www.nga.org/governors/"} icon>
              National Governors Association
            </ExtLink>
            , checked {dayLabel(GOVERNORS_AS_OF)}.
          </p>
        ) : null}
        <p className="src text-[16px] text-(--ink-2) mt-[16px] [&_a]:text-(--ink-2) [&_.ck]:text-(--ink) [&_.ck]:font-semibold [@media(max-width:760px)]:text-[16px] max-w-[none]">
          District lines:{" "}
          <ExtLink className="xl [&_.ic.xs]:w-[14px] [&_.ic.xs]:h-[14px] [&_.ic.xs]:ml-[4px] [&_.ic.xs]:[vertical-align:-2px] [&_.ic.xs]:flex-none" href="https://www.census.gov/geographies/mapping-files/time-series/geo/cartographic-boundary.html" icon>
            U.S. Census Bureau
          </ExtLink>
        </p>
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

        <section className="sec [@media(max-width:760px)]:mt-[48px] [margin-top:var(--sec-gap)] [&_.sec-head_+_.sec]:mt-[32px] [&_.sec_+_.sec]:mt-[56px] [@media(max-width:760px)]:[&_.sec-head_+_.sec]:mt-[24px] [@media(max-width:760px)]:[&_.sec_+_.sec]:mt-[40px] [@media(max-width:760px)]:[body:has(.phead)_&]:mt-[24px] lv" aria-labelledby="h-local" id="local">
          <div className="sec-head flex [align-items:flex-end] justify-between gap-[16px] mb-[24px]">
            <div>
              <h2 id="h-local" className={sectionTitleClasses}>
                Local offices
              </h2>
              <p className="sec-sub text-(--text-muted) [@media(min-width:761px)]:text-[16px] text-(--ink-2) mt-[6px] max-w-[64ch]">The offices {name} voters elect close to home.</p>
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

        <section className={sectionClasses} aria-labelledby="h-official">
          <div className="sec-head flex [align-items:flex-end] justify-between gap-[16px] mb-[24px]">
            <div>
              <h2 id="h-official" className={sectionTitleClasses}>
                Official election office
              </h2>
            </div>
          </div>
          <p>
            <ExtLink className="xl [&_.ic.xs]:w-[14px] [&_.ic.xs]:h-[14px] [&_.ic.xs]:ml-[4px] [&_.ic.xs]:[vertical-align:-2px] [&_.ic.xs]:flex-none" href={state.electionOffice.href} icon>
              {state.electionOffice.label}
            </ExtLink>
          </p>
          <p className="src text-[16px] text-(--ink-2) mt-[16px] [&_a]:text-(--ink-2) [&_.ck]:text-(--ink) [&_.ck]:font-semibold [@media(max-width:760px)]:text-[16px] max-w-[none]">
            Source:{" "}
            <ExtLink className="xl [&_.ic.xs]:w-[14px] [&_.ic.xs]:h-[14px] [&_.ic.xs]:ml-[4px] [&_.ic.xs]:[vertical-align:-2px] [&_.ic.xs]:flex-none" href={ELECTION_OFFICE_SOURCE.href} icon>
              {ELECTION_OFFICE_SOURCE.name}
            </ExtLink>
          </p>
        </section>
        <p className={pageFClasses}>
          <ReportButton>
            <Icon name="flag" size="sm" />
            Report an error
          </ReportButton>
          <Link href="/sources#coverage">Coverage status</Link>
        </p>
      </div>
    </>
  );
}

const sectionTitleClasses = [
  "sec-t [body:has(.crumbs,_.page-root)_&:not(.sm)]:[border-left:0] [body:has(.crumbs,_.page-root)_&:not(.sm)]:pl-0",
  "[body:has(.crumbs,_.page-root)_&]:[border-left-color:var(--red-600)]",
  "[body:has(.crumbs,_.page-root)_&]:[border-left:0] [body:has(.crumbs,_.page-root)_&]:pl-0",
  "[font:700_var(--fs-3)/1.2_var(--serif)] tracking-[-.01em]",
].join(" ");

const sectionClasses = [
  "sec [@media(max-width:760px)]:mt-[48px] [margin-top:var(--sec-gap)] [&_.sec-head_+_.sec]:mt-[32px]",
  "[&_.sec_+_.sec]:mt-[56px] [@media(max-width:760px)]:[&_.sec-head_+_.sec]:mt-[24px]",
  "[@media(max-width:760px)]:[&_.sec_+_.sec]:mt-[40px] [@media(max-width:760px)]:[body:has(.phead)_&]:mt-[24px]",
].join(" ");

const lvGClasses = [
  "lv-g [&_li]:p-[16px] [&_li]:rounded-[12px] [&_li]:[background:var(--surface)]",
  "[&_li]:[border:1px_solid_var(--border)] [&_h3]:[font:700_16px/1.3_var(--sans)] [&_h3]:text-(--text)",
  "[&_p]:mt-[6px] [&_p]:text-[16px] [&_p]:text-(--text-muted) grid grid-cols-[repeat(auto-fit,_minmax(220px,_1fr))]",
  "gap-[12px] mt-[20px]",
].join(" ");

const wrapperClasses = [
  "wrap [@media(max-width:760px)]:[padding-inline:16px] [margin:0_auto]",
  "[max-width:calc(var(--content)_+_2_*_var(--gutter))] [padding-inline:var(--gutter)]",
  "[&.page-top]:[padding-top:var(--page-top)] [&.page-top_>_h1:first-child]:mt-0 [&.page-top_>_.crumbs_+_h1]:mt-0",
].join(" ");

const pageFClasses = [
  "page-f [&_a]:min-h-[44px] [&_a]:inline-flex [&_a]:items-center flex flex-wrap [gap:8px_24px] items-center",
  "mt-[48px] pt-[24px] [border-top:1px_solid_var(--line)]",
].join(" ");
