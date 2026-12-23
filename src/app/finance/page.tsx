import { Section, PageShell, SourceFooter, StatGrid } from "@/components/layout";
import { TextLink } from "@/components/ui";
import { pageMeta, shortMoney, dayLabel, displayName, stateName } from "@/lib/model";
import { ReportButton } from "@/components/tv/client/Report";
import { ExtLink } from "@/components/tv/ExtLink";
import { StatePick } from "@/components/tv/RaceCard";
import { nationalMoney, nationalMoneyLabel, nationalTop, type NationalCampaign } from "@/lib/nationalFinance";

export const metadata = pageMeta({ title: "Finances", path: "/finance", description: "What 2026 U.S. Senate and House campaigns reported to the Federal Election Commission.", });
export const revalidate = 3600;

function TopList({ rows }: { rows: NationalCampaign[] }) {
  return (
    <ul className="ruled-l" role="list">
      {rows.map((row) => (
        <li key={row.candidateId}>
          <ExtLink href={`https://www.fec.gov/data/candidate/${row.candidateId}/`}>{displayName(row.name)}</ExtLink>
          <span className="muted"> · {stateName(row.state)} · {shortMoney(row.receipts)}</span>
        </li>
      ))}
    </ul>
  );
}

export default function FinancePage() {
  const totals = nationalMoney();
  const through = totals.through ? dayLabel(totals.through) : null;
  return (
    <PageShell title="Finances" lede="What 2026 U.S. Senate and House campaigns reported to the Federal Election Commission (FEC).">
      <StatePick to="races" label="State" id="state-pick-finance" />
      <StatGrid stats={[
        { label: "Raised", value: nationalMoneyLabel(totals.raised) },
        { label: "Spent", value: nationalMoneyLabel(totals.spent) },
        { label: "Cash on hand", value: nationalMoneyLabel(totals.cash) },
        { label: "Campaigns reporting", value: totals.campaigns.toLocaleString("en-US") },
      ]} />
      <Section headingId="h-sen-money" title="Most money raised" titleClassName="sec-t sm">
        <h3 className="sub-h">U.S. Senate</h3>
        <TopList rows={nationalTop("senate")} />
        <h3 className="sub-h">U.S. House</h3>
        <TopList rows={nationalTop("house")} />
      </Section>
      <SourceFooter summary="Sources"><p className="fnote"><ExtLink href={totals.sourceUrl} icon>FEC candidate totals</ExtLink>{through ? `, through ${through}` : ""}.</p></SourceFooter>
      <p className="page-f"><ReportButton /><TextLink href="/sources">Where our facts come from</TextLink></p>
    </PageShell>
  );
}
