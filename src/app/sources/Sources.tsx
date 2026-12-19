import { TextLink } from "@/components/ui/TextLink";
import { Section } from "@/components/page/Section";
import { DataTable } from "@/components/page/DataTable";
import { PageShell } from "@/components/page/PageShell";
import { Input } from "@/components/ui";
import calendar from "../../../data/ky-election-calendar.json";
import film from "../../../data/ky-hero-film.json";
import stanceData from "../../../data/ky-stances.json";
import { ReportButton } from "@/components/tv/client/Report";
import { SourceFilter } from "@/components/tv/client/SourceFilter";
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
    <PageShell nested
      crumbs={[{ href: "/", label: "Home" }, { label: "Sources and methodology" }]}
      title="Sources and methodology"
    >
      <p className="lede text-[18px] text-(--text-muted) mt-[12px] max-w-[62ch]">Where every fact and photo on THE VOTE comes from, and what is live.</p>
      <nav className="jump flex gap-3 flex-wrap mt-[40px] [padding:8px_0] [border-top:1px_solid_var(--line)] [border-bottom:1px_solid_var(--line)] rounded-card" aria-label="On this page">
        <TextLink href="#coverage">Coverage status</TextLink>
        <TextLink href="#method">How we check</TextLink>
        <TextLink href="#list">Sources</TextLink>
        <TextLink href="#credits">Photo credits</TextLink>
        <TextLink href="#independence">Independence</TextLink>
      </nav>
      <Section
        grouped
        id="coverage"
        headingId="h-cov"
        title="Coverage status"
      >
        <div className={tableScrollClasses} role="region" aria-label="Coverage status table" tabIndex={0}>
          <DataTable
            className={tableClasses}
            rows={coverage}
            keyOf={([feature]) => feature}
            cols={[
              { label: "Feature", rowHeader: true, render: ([feature]) => feature },
              {
                label: "Status",
                render: ([, status]) => (
                  <span className={`cov inline-block text-[14px] font-bold [padding:3px_10px] rounded-ui whitespace-nowrap [border:1px_solid_var(--line-2)] ${status}`}>{STATUS_LABEL[status]}</span>
                ),
              },
              { label: "Source", render: ([,, source]) => source },
              { label: "Refresh", ...desktopColumn, render: ([,,, refresh]) => refresh },
            ]}
          />
        </div>
      </Section>
      <Section
        grouped
        id="method"
        headingId="h-m"
        title="How we check"
      >
        <ul className="checks flex flex-col gap-[10px] mb-[24px]">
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
      </Section>
      <SourceFilter>
        <Section
          grouped
          id="list"
          headingId="h-l"
          title="Sources"
        >
          <div className="field flex flex-col gap-[6px] sf max-w-[480px]">
            <Input hideLabel label="Filter sources"  id="sfilter" type="search" placeholder="Filter sources and credits…" />
          </div>
          <div className="sgrid grid grid-cols-[repeat(auto-fill,_minmax(min(320px,_100%),_1fr))] gap-[32px] mt-[24px]">
            {groups
              .filter((group) => group.links.length)
              .map((group, index) => (
                <section className="sgroup" data-sgroup key={group.title} aria-labelledby={`sg-${index}`}>
                  <h3 id={`sg-${index}`}>{group.title}</h3>
                  <ul className="srclist">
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
        </Section>
        <Section
          grouped
          id="credits"
          headingId="h-med"
          title="Photo credits"
        >
          <div className={tableScrollClasses} role="region" aria-label="Photo credits table" tabIndex={0}>
            <DataTable
              className={tableClasses}
              rows={credits}
              keyOf={row => row.key}
              searchText={row => `${row.name} ${row.author}`.toLowerCase()}
              cols={[
                { label: "Image", render: row => row.name },
                { label: "Author", ...desktopColumn, render: row => row.author },
                { label: "License", render: row => row.license },
                {
                  label: "Link",
                  render: row => <ExtLink href={row.url} icon label={`Source for ${row.name}`}>Source</ExtLink>,
                },
              ]}
            />
          </div>
        </Section>
      </SourceFilter>
      <Section
        grouped
        id="independence"
        headingId="h-ind"
        title="Independence and affiliations"
      >
        <div className="empty sm">
          <p className="empty-t [font:700_22px/1.2_var(--serif)]">Awaiting approved text.</p>
          <p>THE VOTE’s statement on ownership, funding and affiliations will appear here.</p>
        </div>
      </Section>
      <p className="page-f flex flex-wrap [gap:8px_24px] items-center mt-[48px] pt-[24px] [border-top:1px_solid_var(--line)]">
        <ReportButton>
          <Icon name="flag" size="sm" />
          Report an error
        </ReportButton>
      </p>
    </PageShell>
  );
}

const tableScrollClasses = "tscroll overflow-x-auto";

const tableClasses = "tbl w-full [border-collapse:collapse] text-[16px]";

const desktopColumn = {
  className: "hide-m",
  headerClassName: "hide-m",
};
