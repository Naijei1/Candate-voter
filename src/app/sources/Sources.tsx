import { Input } from "@/components/ui";
import calendar from "../../../data/ky-election-calendar.json";
import film from "../../../data/ky-hero-film.json";
import stanceData from "../../../data/ky-stances.json";
import { ReportButton } from "@/components/tv/client/Report";
import { SourceFilter } from "@/components/tv/client/SourceFilter";
import { Crumbs } from "@/components/ui/Guide";
import { ExtLink } from "@/components/tv/ExtLink";
import { Icon } from "@/components/ui/Icon";
import { dayLabel } from "@/lib/format";
import { DIRECTORY_SOURCES } from "@/lib/local/governments";
import { KY_BALLOT_CHECKED, KY_BALLOT_SOURCES, kyPerson } from "@/lib/site/ky-ballot";
import { KY_CONGRESSIONAL_ROSTER_SOURCE } from "@/lib/site/ky-officeholders";
import { kyStatewide } from "@/lib/site/ky-statewide";
import { profileVoteSelection } from "@/lib/site/profiles";
import { allPortraits } from "@/lib/site/stances";
import { stateConfig } from "@/lib/states";
import { newsFeed } from "@/lib/tv/news";

type Status = "working" | "demonstration" | "awaiting" | "planned";
const STATUS_LABEL: Record<Status, string> = { working: "Working", demonstration: "Demonstration", awaiting: "Awaiting content", planned: "Planned" };

export default async function SourcesPage() {
  const state = stateConfig();
  const news = await newsFeed();
  const newsChecked = news
    .map((item) => item.retrievedAt)
    .sort()
    .at(-1);
  const newsSources = [...new Map(news.map((item) => [item.source, item])).values()];
  const coverage: Array<[string, Status, string, string]> = [
    [`${state.name} federal candidates (Senate, House)`, "working", `${state.filings.name}; Clerk of the House`, `Checked by hand, last ${dayLabel(KY_BALLOT_CHECKED)}`],
    ["Campaign money (raised, spent, cash on hand)", "working", "FEC candidate totals and committee reports", "Each FEC filing deadline"],
    ["Outside spending", "working", "FEC independent expenditures", "Each FEC filing deadline"],
    ["Issue positions", "working", "Candidate websites, questionnaires, official offices", `Last checked ${dayLabel(stanceData.checkedOn)}`],
    ["House voting records", "working", "House Clerk roll calls", `Last checked ${dayLabel(profileVoteSelection.checkedOn)}`],
    ["News", "working", newsSources.map((item) => item.source).join("; ") || "No feeds", newsChecked ? `Snapshot, ${dayLabel(newsChecked)}` : "Not applicable"],
    ["Ask", "demonstration", "Matches questions to this site’s records", "Same as the records"],
    ["Follow and alerts", "demonstration", "Saved on this device; nothing is sent", "Not applicable"],
    ["Report an error", "working", "Sent to THE VOTE’s corrections inbox", "Not applicable"],
    ["PAC profile", "working", "FEC rows for each PAC", "Each FEC filing deadline"],
    ["Polls", "awaiting", "No qualifying polls found", "Reviewed with each update"],
    ["Ballot measures", "awaiting", `${state.filings.name}, once certified`, "Not applicable"],
    ["Endorsements", "awaiting", "Endorsers’ own statements", "Not applicable"],
    ["State, county, city, judicial and school-board contests", "planned", "State and county election offices", "Not applicable"],
    ["Other states", "planned", "Each state election office", "Not applicable"],
  ];
  const groups: Array<{ title: string; links: Array<{ label: string; url: string }> }> = [
    {
      title: "Election offices",
      links: [
        { label: `${state.filings.name}, candidate filings`, url: state.filings.href },
        { label: `${state.results.sourceName}, ${state.cycle} election calendar`, url: calendar[0].sourceUrl },
        { label: `${state.results.sourceName}, official results`, url: state.results.official.href },
        { label: `${state.results.sourceName}, county clerks`, url: "https://elect.ky.gov/About-Us/Pages/County-Clerks.aspx" },
      ],
    },
    {
      title: "Congress",
      links: [
        { label: `Clerk of the House, ${state.cycle} nominations`, url: KY_BALLOT_SOURCES[1].url },
        { label: "House Clerk roll-call votes", url: "https://clerk.house.gov/Votes" },
        { label: "Congress legislators, current members", url: KY_CONGRESSIONAL_ROSTER_SOURCE },
      ],
    },
    {
      title: "History",
      links: [
        { label: "U.S. Senate, party division", url: "https://www.senate.gov/about/parties-leadership/party-division.htm" },
        { label: "U.S. House History, party divisions", url: "https://history.house.gov/Institution/Party-Divisions/Party-Divisions/" },
      ],
    },
    {
      title: "Campaign money",
      links: [
        { label: `FEC candidate totals, ${state.name} ${state.cycle}`, url: `https://www.fec.gov/data/candidates/?election_year=${state.cycle}&state=${state.code}` },
        { label: "FEC committee reports and filings", url: "https://www.fec.gov/data/committees/" },
        { label: "FEC independent expenditures", url: "https://www.fec.gov/data/independent-expenditures/" },
      ],
    },
    {
      title: "Maps",
      links: [
        { label: "Census Bureau, 120th Congress district files", url: "https://www2.census.gov/programs-surveys/decennial/rdo/mapping-files/2027/120-congressional-district-befs/cd120.zip" },
        { label: "Census Bureau, county boundaries 2023", url: "https://www2.census.gov/geo/tiger/GENZ2023/shp/cb_2023_us_county_5m.zip" },
        { label: "Census Bureau, 119th Congress boundaries", url: "https://www.census.gov/geographies/mapping-files/time-series/geo/cartographic-boundary.html" },
      ],
    },
    {
      title: "Local governments",
      links: [
        ...DIRECTORY_SOURCES.map((source) => ({ label: `${source.name} (${source.license})`, url: source.url })),
      ],
    },
    { title: "News", links: newsSources.map((item) => ({ label: item.source, url: item.sourceUrl })) },
  ];
  const { senators, officers } = kyStatewide();
  const officials = [...senators, ...officers];
  const portraits = allPortraits();
  const credits = [
    ...portraits.map(([id, photo]) => {
      const official = officials.find((person) => person.id === id);
      return { key: id, name: kyPerson(id)?.person.name ?? (official ? `${official.name}, ${official.office}` : id), author: photo.author, license: photo.license, url: photo.sourceUrl };
    }),
    ...officials
      .filter((person) => !portraits.some(([id]) => id === person.id))
      .flatMap((person) =>
        person.photo ? [{ key: person.id, name: `${person.name}, ${person.office}`, author: person.photo.credit, license: person.photo.license, url: person.photo.sourceUrl }] : [],
      ),
    ...film.map((clip) => ({ key: clip.sourceUrl, name: `Home film, “${clip.title}”`, author: clip.author, license: clip.license, url: clip.sourceUrl })),
  ];
  return (
    <div className="wrap [@media(max-width:760px)]:[padding-inline:16px] [margin:0_auto] [max-width:calc(var(--content)_+_2_*_var(--gutter))] [padding-inline:var(--gutter)] [&.page-top]:[padding-top:var(--page-top)] [&.page-top_>_h1:first-child]:mt-0 [&.page-top_>_.crumbs_+_h1]:mt-0">
      <Crumbs items={[{ href: "/", label: "Home" }, { label: "Sources and methodology" }]} />
      <h1 className="t-h1 [&.pt]:mt-[8px] [@media(max-width:760px)]:text-[36px] [@media(max-width:760px)]:[body:has(.chead)_&.pt]:text-[28px] [@media(max-width:760px)]:[body:has(.chead)_&.pt]:pt-[12px] [text-wrap:balance] text-(--text) [font:700_var(--fs-5)/1.15_var(--serif)] tracking-[-.02em] pt [p&]:text-[16px] [p&]:leading-[1.45] [&:has(~_.pmore[open])]:hidden font-semibold [&.rep]:text-(--text) [&.dem]:text-(--text) [&.ind]:text-(--text) [&.oth]:text-(--text) [&.wi]:text-(--text) [&.lib]:text-(--text) [&.kp]:text-(--text)">Sources and methodology</h1>
      <p className="lede text-[18px] text-(--text-muted) mt-[12px] max-w-[62ch] [@media(max-width:760px)]:text-[18px] [@media(max-width:760px)]:[body:has(.chead)_&]:text-[16px] [@media(max-width:760px)]:[body:has(.chead)_&]:[margin-block:4px_8px] [@media(min-width:761px)]:text-[18px] [&.sm]:text-[16px] [&.sm]:mt-0 [&.sm]:mb-[16px]">Where every fact and photo on THE VOTE comes from, and what is live.</p>
      <nav className="jump flex [gap:4px_8px] flex-wrap mt-[40px] [padding:8px_0] [border-top:1px_solid_var(--line)] [border-bottom:1px_solid_var(--line)] [&_a]:min-h-[44px] [&_a]:inline-flex [&_a]:items-center [&_a]:[padding:0_12px] [&_a]:font-semibold [&_a]:text-[16px] [&_a]:text-(--ink) [&_a]:no-underline [&_a]:rounded-[12px] [&_a:hover]:[background:var(--band)] [@media(max-width:760px)]:[flex-wrap:nowrap] [@media(max-width:760px)]:overflow-x-auto [@media(max-width:760px)]:[scrollbar-width:none] [@media(max-width:760px)]:[margin-inline:-16px] [@media(max-width:760px)]:[padding-inline:16px] [@media(max-width:760px)]:[&_a]:flex-none [@media(max-width:760px)]:[body:has(.chead)_&]:[padding-block:0] [@media(max-width:760px)]:[body:has(.chead)_&_a]:[padding:8px_10px] [@media(max-width:760px)]:[body:has(.chead)_&_a]:min-h-[44px] [@media(max-width:760px)]:[scroll-snap-type:x_proximity] [@media(max-width:760px)]:[scroll-padding-inline:16px] [@media(max-width:760px)]:[-webkit-mask-image:linear-gradient(90deg,_#000_calc(100%_-_40px),_transparent)] [@media(max-width:760px)]:[mask-image:linear-gradient(90deg,_#000_calc(100%_-_40px),_transparent)] [@media(max-width:760px)]:[&_>_*]:[scroll-snap-align:start] [@media(max-width:760px)]:pr-[40px] rounded-[12px] [@media(max-width:760px)]:[body:has(.phead)_&]:[margin-inline:0] [&_.jump-l]:[flex:0_0_100%] [&_.jump-l]:text-[14px] [&_.jump-l]:font-bold [&_.jump-l]:text-(--ink-2) [&_.jump-l]:[padding:4px_12px_0] [&_.jump-l]:tracking-[.02em] [@media(max-width:700px)]:flex-wrap [@media(max-width:700px)]:[overflow-x:visible] [@media(max-width:700px)]:pr-[16px] [@media(max-width:700px)]:[-webkit-mask-image:none] [@media(max-width:700px)]:[mask-image:none] [@media(max-width:700px)]:[&_a]:[flex:0_1_auto] [:root_&.pjump]:sticky [:root_&.pjump]:[top:var(--hh)] [:root_&.pjump]:z-[6] [:root_&.pjump]:mt-[24px] [:root_&.pjump]:[padding:0_8px] [:root_&.pjump]:[gap:0_4px] [:root_&.pjump]:[flex-wrap:nowrap] [:root_&.pjump]:items-center [:root_&.pjump]:overflow-x-auto [:root_&.pjump]:[scrollbar-width:none] [:root_&.pjump]:[background:var(--surface)] [:root_&.pjump]:[border:0] [:root_&.pjump]:[border-bottom:1px_solid_var(--line)] [:root_&.pjump]:rounded-none [:root_&.pjump]:[box-shadow:0_6px_12px_-10px_rgb(40_46_53_/_30%)] [:root_&.pjump_.jump-l]:flex-none [:root_&.pjump_.jump-l]:[padding:0_8px_0_4px] [:root_&.pjump_a]:flex-none [:root_&.pjump_a]:min-h-[44px] [@media(max-width:760px)]:[:root_&.pjump]:[margin-inline:-16px] [@media(max-width:760px)]:[:root_&.pjump]:[padding-inline:8px_40px] [@media(max-width:760px)]:[:root_&.pjump]:[-webkit-mask-image:linear-gradient(90deg,_#000_calc(100%_-_40px),_transparent)] [@media(max-width:760px)]:[:root_&.pjump]:[mask-image:linear-gradient(90deg,_#000_calc(100%_-_40px),_transparent)] [@media(max-width:760px)]:[:root_&.pjump_.jump-l]:absolute [@media(max-width:760px)]:[:root_&.pjump_.jump-l]:w-[1px] [@media(max-width:760px)]:[:root_&.pjump_.jump-l]:h-[1px] [@media(max-width:760px)]:[:root_&.pjump_.jump-l]:overflow-hidden [@media(max-width:760px)]:[:root_&.pjump_.jump-l]:[clip:rect(0_0_0_0)]" aria-label="On this page">
        <a href="#coverage">Coverage status</a>
        <a href="#method">How we check</a>
        <a href="#list">Sources</a>
        <a href="#credits">Photo credits</a>
        <a href="#independence">Independence</a>
      </nav>
      <section className={sectionClasses} id="coverage" aria-labelledby="h-cov">
        <div className="sec-head flex [align-items:flex-end] justify-between gap-[16px] mb-[24px]">
          <div>
            <h2 id="h-cov" className={sectionTitleClasses}>
              Coverage status
            </h2>
          </div>
        </div>
        <div className={tableScrollClasses} role="region" aria-label="Coverage status table" tabIndex={0}>
          <table className={tableClasses}>
            <thead>
              <tr>
                <th scope="col">Feature</th>
                <th scope="col">Status</th>
                <th scope="col">Source</th>
                <th scope="col" className="hide-m [@media(max-width:760px)]:hidden">
                  Refresh
                </th>
              </tr>
            </thead>
            <tbody>
              {coverage.map(([feature, status, source, refresh]) => (
                <tr key={feature}>
                  <th scope="row">{feature}</th>
                  <td>
                    <span className={`cov inline-block text-[14px] font-bold [padding:3px_10px] rounded-[999px] whitespace-nowrap [border:1px_solid_var(--line-2)] [&.working]:[background:var(--map-on)] [&.working]:text-(--bg) [&.working]:[border-color:var(--map-on)] [&.demonstration]:[background:color-mix(in_srgb,_var(--warn)_12%,_transparent)] [&.demonstration]:[border-color:color-mix(in_srgb,_var(--warn)_45%,_transparent)] [&.planned]:[border-style:dashed] [&.planned]:text-(--ink-2) ${status}`}>{STATUS_LABEL[status]}</span>
                  </td>
                  <td>{source}</td>
                  <td className="hide-m [@media(max-width:760px)]:hidden">{refresh}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section className={sectionClasses} id="method" aria-labelledby="h-m">
        <div className="sec-head flex [align-items:flex-end] justify-between gap-[16px] mb-[24px]">
          <div>
            <h2 id="h-m" className={sectionTitleClasses}>
              How we check
            </h2>
          </div>
        </div>
        <ul className="checks flex flex-col gap-[10px] mb-[24px] [&_li]:flex [&_li]:gap-[10px] [&_li]:items-start [&_.ic]:text-(--ok) [&_.ic]:mt-[4px]">
          {[
            "Every fact links to its official record or to the candidate’s own words.",
            "A candidate’s claims are labelled as theirs and kept apart from verified facts.",
            "Each data block shows when it was last checked. If a source fails, we say so.",
            "Federal filings, state filings, ballot status and photos are checked separately.",
            "We show no race ratings, margins or vote counts.",
          ].map((line) => (
            <li key={line}>
              <Icon name="check" size="sm" />
              {line}
            </li>
          ))}
        </ul>
      </section>
      <SourceFilter>
        <section className={sectionClasses} id="list" aria-labelledby="h-l">
          <div className="sec-head flex [align-items:flex-end] justify-between gap-[16px] mb-[24px]">
            <div>
              <h2 id="h-l" className={sectionTitleClasses}>
                Sources
              </h2>
            </div>
          </div>
          <div className="field flex flex-col gap-[6px] [&_label]:text-[16px] [&_label]:font-semibold sf max-w-[480px]">
            <Input hideLabel label="Filter sources"  id="sfilter" type="search" placeholder="Filter sources and credits…" />
          </div>
          <div className="sgrid grid grid-cols-[repeat(auto-fill,_minmax(min(320px,_100%),_1fr))] gap-[32px] mt-[24px]">
            {groups
              .filter((group) => group.links.length)
              .map((group, index) => (
                <section className="sgroup [&_h3]:[font:700_18px/1.2_var(--serif)] [&_h3]:mb-[8px]" data-sgroup key={group.title} aria-labelledby={`sg-${index}`}>
                  <h3 id={`sg-${index}`}>{group.title}</h3>
                  <ul className="srclist [&_li]:[padding:10px_0] [&_li]:[border-bottom:1px_solid_var(--line)] [@media(pointer:coarse)]:[&_a]:min-h-[44px] [@media(pointer:coarse)]:[&_a]:inline-flex [@media(pointer:coarse)]:[&_a]:items-center">
                    {group.links.map((link) => (
                      <li key={link.url} data-s={link.label.toLowerCase()}>
                        <ExtLink href={link.url} icon>
                          {link.label}
                        </ExtLink>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
          </div>
        </section>
        <section className={sectionClasses} id="credits" aria-labelledby="h-med">
          <div className="sec-head flex [align-items:flex-end] justify-between gap-[16px] mb-[24px]">
            <div>
              <h2 id="h-med" className={sectionTitleClasses}>
                Photo credits
              </h2>
            </div>
          </div>
          <div className={tableScrollClasses} role="region" aria-label="Photo credits table" tabIndex={0}>
            <table className={tableClasses}>
              <thead>
                <tr>
                  <th scope="col">Image</th>
                  <th scope="col" className="hide-m [@media(max-width:760px)]:hidden">
                    Author
                  </th>
                  <th scope="col">License</th>
                  <th scope="col">Link</th>
                </tr>
              </thead>
              <tbody>
                {credits.map((row) => (
                  <tr key={row.key} data-s={`${row.name} ${row.author}`.toLowerCase()}>
                    <td>{row.name}</td>
                    <td className="hide-m [@media(max-width:760px)]:hidden">{row.author}</td>
                    <td>{row.license}</td>
                    <td>
                      <ExtLink href={row.url} icon label={`Source for ${row.name}`}>
                        Source
                      </ExtLink>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </SourceFilter>
      <section className={sectionClasses} id="independence" aria-labelledby="h-ind">
        <div className="sec-head flex [align-items:flex-end] justify-between gap-[16px] mb-[24px]">
          <div>
            <h2 id="h-ind" className={sectionTitleClasses}>
              Independence and affiliations
            </h2>
          </div>
        </div>
        <div className="empty sm">
          <p className="empty-t [font:700_22px/1.2_var(--serif)]">Awaiting approved text.</p>
          <p>THE VOTE’s statement on ownership, funding and affiliations will appear here.</p>
        </div>
      </section>
      <p className="page-f [&_a]:min-h-[44px] [&_a]:inline-flex [&_a]:items-center flex flex-wrap [gap:8px_24px] items-center mt-[48px] pt-[24px] [border-top:1px_solid_var(--line)]">
        <ReportButton>
          <Icon name="flag" size="sm" />
          Report an error
        </ReportButton>
      </p>
    </div>
  );
}

const sectionClasses = [
  "sec [@media(max-width:760px)]:mt-[48px] [margin-top:var(--sec-gap)] [&_.sec-head_+_.sec]:mt-[32px]",
  "[&_.sec_+_.sec]:mt-[56px] [@media(max-width:760px)]:[&_.sec-head_+_.sec]:mt-[24px]",
  "[@media(max-width:760px)]:[&_.sec_+_.sec]:mt-[40px] [@media(max-width:760px)]:[body:has(.phead)_&]:mt-[24px]",
].join(" ");

const sectionTitleClasses = [
  "sec-t [body:has(.crumbs,_.page-root)_&:not(.sm)]:[border-left:0] [body:has(.crumbs,_.page-root)_&:not(.sm)]:pl-0",
  "[body:has(.crumbs,_.page-root)_&]:[border-left-color:var(--red-600)]",
  "[body:has(.crumbs,_.page-root)_&]:[border-left:0] [body:has(.crumbs,_.page-root)_&]:pl-0",
  "[font:700_var(--fs-3)/1.2_var(--serif)] tracking-[-.01em]",
].join(" ");

const tableScrollClasses = [
  "tscroll overflow-x-auto",
  "[@media(max-width:760px)]:[&:not(.at-end)]:[-webkit-mask-image:linear-gradient(90deg,_#000_calc(100%_-_48px),_transparent)]",
  "[@media(max-width:760px)]:[&:not(.at-end)]:[mask-image:linear-gradient(90deg,_#000_calc(100%_-_48px),_transparent)]",
].join(" ");

const tableClasses = [
  "tbl w-full [border-collapse:collapse] text-[16px] [&_th]:text-left [&_th]:[padding:12px_12px_12px_0]",
  "[&_th]:[border-bottom:1px_solid_var(--line)] [&_th]:[vertical-align:top] [&_td]:text-left",
  "[&_td]:[padding:12px_12px_12px_0] [&_td]:[border-bottom:1px_solid_var(--line)] [&_td]:[vertical-align:top]",
  "[&_thead_th]:text-[16px] [&_thead_th]:text-(--ink-2) [&_thead_th]:font-bold",
  "[&_thead_th]:[border-bottom:2px_solid_var(--line-2)] [&_tbody_th]:font-semibold [&_.r]:text-right [&_.r]:pr-0",
  "[&_.r]:pl-[16px] [&_.r_+_:is(th,_td)]:pl-[24px] [&_thead_th.r]:whitespace-nowrap [&_td.r]:tabular-nums",
  "[&_td.r]:whitespace-nowrap [&_.ptag]:mr-[6px] [@media(max-width:760px)]:text-[16px] [&_.ui-btn--sm]:min-h-[44px]",
  "[&_.ui-btn--sm]:whitespace-nowrap [@media(max-width:600px)]:[&_.ui-btn--sm]:[padding:0_10px]",
  "[@media(max-width:600px)]:[&_.ui-btn--sm]:text-[16px]",
].join(" ");
