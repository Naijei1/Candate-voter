import copy from "../../../data/copy.json";
import { Input, Icon, TextLink } from "@/components/ui"; import { Section, DataTable, PageShell } from "@/components/layout";
import { ReportButton } from "@/components/tv/client/Report"; import { SourceFilter } from "@/components/tv/client/NewsFeed";
import { CreditLink, creditNeedsLink } from "./CreditLink";
import { SourceText } from "@/components/tv/SourceText";
type Status = "working" | "demonstration" | "awaiting" | "planned";
const STATUS_LABEL: Record<Status, string> = { working: "Working", demonstration: "Demonstration", awaiting: "Awaiting content", planned: "Planned" };
import { sourceDirectory } from "@/lib/view";
export default async function SourcesPage() {
  const { coverage, groups, credits } = await sourceDirectory();
  return (<PageShell nested crumbs={[{ label: "Sources and methodology" }]} title="Sources and methodology" >
      <p className="lede">Where every fact and photo on THE VOTE comes from, and what is live.</p> <nav className="jump flex gap-3 flex-wrap mt-10 p-3 rounded-card" aria-label="On this page"> <TextLink href="#coverage">Coverage status</TextLink> <TextLink href="#method">How we check</TextLink>
        <TextLink href="#list">Sources</TextLink> <TextLink href="#credits">Photo credits</TextLink> <TextLink href="#independence">Independence</TextLink> </nav> <Section grouped id="coverage" headingId="h-cov" title="Coverage status" >
        <div className="overflow-x-auto" role="region" aria-label="Coverage status table" tabIndex={0}> <DataTable className={tableClasses} rows={coverage} keyOf={([feature]) => feature} cols={[ { label: "Feature", rowHeader: true, render: ([feature]) => feature },
              { label: "Status", render: ([, status]) => (<span className={`inline-block font-bold p-3 rounded-ui whitespace-nowrap ${status}`}>{STATUS_LABEL[status]}</span>), }, { label: "Source", render: ([,, source]) => source },
              { label: "Refresh", ...desktopColumn, render: ([,,, refresh]) => refresh }, ]}/></div> </Section> <Section grouped id="method" headingId="h-m" title="How we check" > <ul className="flex flex-col gap-2 mb-6"> {copy.method.map((line) => (<li key={line}><Icon name="check" size="sm" />{line}</li>))}</ul> </Section> <SourceFilter>
        <Section grouped id="list" headingId="h-l" title="Sources" > <div className="field max-w-120"><Input hideLabel label="Filter sources"  id="sfilter" type="search" placeholder="Filter sources and credits…" /></div> <div className="grid md:grid-cols-2 gap-8 mt-6">
            {groups.filter((group) => group.links.length).map((group, index) => (<section data-sgroup key={group.title} aria-labelledby={`sg-${index}`}> <h3 id={`sg-${index}`}>{group.title}</h3>
                  <ul>{group.links.map((link) => (<li key={link.url} data-s={link.label.toLowerCase()}><SourceText href={link.url}>{link.label}</SourceText></li>))}</ul></section>))}</div> </Section> <Section grouped id="credits" headingId="h-med" title="Photo credits" >
          <p>Our cropped versions of CC BY-SA photos are available under the same license as the original.</p>
          <div className="overflow-x-auto" role="region" aria-label="Photo credits table" tabIndex={0}>
            <DataTable className={tableClasses} rows={credits} keyOf={row => row.key} searchText={row => `${row.name} ${row.author}`.toLowerCase()} cols={[ { label: "Image", render: row => row.name }, { label: "Author", ...desktopColumn, render: row => row.author }, { label: "License", render: row => creditNeedsLink(row.license) && row.licenseUrl ? <CreditLink href={row.licenseUrl}>{row.license}</CreditLink> : row.license }, { label: "Changes", render: row => row.changes ?? "" }, { label: "Link", render: row => creditNeedsLink(row.license) ? <> <CreditLink href={row.url} label={`Source for ${row.name}`}>Source</CreditLink>{row.extraUrl ? <>{" "}<CreditLink href={row.extraUrl} label={`Second source for ${row.name}`}>Source</CreditLink></> : null}</> : <SourceText href={row.url}>Source</SourceText>, }, ]}/></div></Section>
      </SourceFilter> <Section grouped id="independence" headingId="h-ind" title="Independence and affiliations" ><div className="empty sm"><p className="empty-t">Awaiting approved text.</p><p>THE VOTE’s statement on ownership, funding and affiliations will appear here.</p></div></Section>
      <p className="page-f"><ReportButton><Icon name="flag" size="sm" />Report an error</ReportButton></p></PageShell>); }
 const tableClasses = "tbl w-full";
const desktopColumn = { className: "hidden md:table-cell", headerClassName: "hidden md:table-cell", };
