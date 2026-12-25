import { Section, PageShell, SourceFooter, StatGrid } from "@/components/layout";
import { TextLink } from "@/components/ui";
import { pageMeta, shortMoney, dayLabel, stateName } from "@/lib/model";
import { ReportButton } from "@/components/tv/client/Report";
import { SourceText } from "@/components/tv/SourceText";
import { StateMap } from "@/components/tv/NationalRaces";
import { campaignDisplayName, campaignHref, nationalMoney, nationalMoneyLabel, nationalTop, type NationalCampaign } from "@/lib/nationalFinance";

export const metadata = pageMeta({ title: "Finances", path: "/finance", description: "What 2026 U.S. Senate and House campaigns reported to the Federal Election Commission.", });
export const revalidate = 3600;

function TopList({ rows }: { rows: NationalCampaign[] }) {
  return (
    <ul className="ruled-l" role="list">
      {rows.map((row) => (
        <li key={row.candidateId}>
          <TextLink className="tap" href={campaignHref(row)}>{campaignDisplayName(row)}</TextLink>
          <span className="muted whitespace-nowrap"> · {stateName(row.state)} · {shortMoney(row.receipts)}</span>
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
      <StatGrid stats={[
        { label: "Raised", value: nationalMoneyLabel(totals.raised) },
        { label: "Spent", value: nationalMoneyLabel(totals.spent) },
        { label: "Cash on hand", value: nationalMoneyLabel(totals.cash) },
        { label: "Campaigns reporting", value: totals.campaigns.toLocaleString("en-US") },
      ]} />
      <Section headingId="h-state-money" title="Races by state">
        <StateMap id="state-pick-finance" label="Races by state" to={["races"]} compact />
      </Section>
      <Section headingId="h-sen-money" title="Most money raised" titleClassName="sec-t sm">
        <h3 className="sub-h">U.S. Senate</h3>
        <TopList rows={nationalTop("senate")} />
        <h3 className="sub-h">U.S. House</h3>
        <TopList rows={nationalTop("house")} />
      </Section>
      <SourceFooter summary="Sources"><p className="fnote"><SourceText href={totals.sourceUrl}>FEC candidate totals</SourceText>{through ? `, through ${through}` : ""}.</p></SourceFooter>
      <p className="page-f"><ReportButton /><TextLink href="/sources">Where our facts come from</TextLink></p>
    </PageShell>
  );
}
