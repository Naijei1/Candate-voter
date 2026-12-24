import { dayLabel } from "@/lib/model";
import { SourceText } from "@/components/tv/SourceText";
import { Section, SourceFooter } from "@/components/layout";
import { DIRECTORY_AS_OF, DIRECTORY_CENSUS_URL, GOVERNMENT_TYPES, countByType, governmentSummary, loadGovernments } from "@/lib/officials";
const number = new Intl.NumberFormat("en-US");
export function GovernmentSourceLine() {
  return (<SourceFooter source><SourceText href={DIRECTORY_CENSUS_URL}>U.S. Census Bureau, Government Units Listing</SourceText>, as of {dayLabel(DIRECTORY_AS_OF)} (public domain). Websites are as governments reported them to the Census and may have changed.</SourceFooter>); }
export function LocalGovernmentsSection({ code, stateName, headingId, headingLevel }: { code: string; stateName: string; headingId?: string; headingLevel?: number; }) {
  const summary = governmentSummary(code), Heading = headingLevel === 3 ? "h3" : "h2";
  return <section className="sec"><Heading id={headingId}>Local governments</Heading>
    {summary ? <ul>{summary.byType.map(row => <li key={row.id}>{row.plural} · {number.format(row.count)}</li>)}</ul>
      : <p>The government directory for {stateName} is missing from our records.</p>}
    <GovernmentSourceLine /></section>; }
export async function CountyGovernmentsSection({ code, countyName }: { code: string; countyName: string; stateName: string }) {
  const state = await loadGovernments(code); const county = state?.file.counties.find(name => name === countyName || name === countyName + " County");
  if (!county || !state) return null;
  const counts = countByType(state, { county });
  return <Section title={"Local governments in " + county}><ul>{GOVERNMENT_TYPES.map(row => <li key={row.id}>{row.plural} · {counts[row.id]}</li>)}</ul><GovernmentSourceLine /></Section>; }
