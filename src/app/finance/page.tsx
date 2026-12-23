import { Section, PageShell, SourceFooter } from "@/components/layout"; import { TextLink } from "@/components/ui"; import { pageMeta, stateConfig } from "@/lib/model";
import { MoneyFilter } from "@/components/tv/client/MoneyFilter";
import { ReportButton } from "@/components/tv/client/Report";  import { ExtLink } from "@/components/tv/ExtLink";
import { MoneyList } from "@/components/tv/money"; import { StatePick } from "@/components/tv/RaceCard"; import { KY_BALLOT_SOURCES, allRaces, pacs } from "@/lib/view";
export const metadata = pageMeta({ title: "Finances", path: "/finance", description: "Who gives to Kentucky’s U.S. Senate and House campaigns, from Federal Election Commission reports.", });
export const revalidate = 3600;
export default function FinancePage() { const state = stateConfig(); const races = allRaces(state); const keyOf = (office: string, district?: string | null) => (office === "senate" ? "senate" : String(Number(district))); const sets = Object.fromEntries(
    races.map((race) => [ keyOf(race.office, race.district), <Section key={race.raceId} headingId={`f-${race.raceId}`} title={<TextLink href={`/races/${race.raceId}?tab=money`}>{race.title}</TextLink>} className="sec mt-8" titleClassName="sec-t sm" ><MoneyList race={race} /></Section>, ]), );
  const repeatGivers = pacs().filter((pac) => new Set(pac.gifts.map((gift) => gift.candidateId)).size > 1); return (<PageShell title="Finances" lede="Who gives to Kentucky’s U.S. Senate and House campaigns, from Federal Election Commission (FEC) reports. For other states, see who filed." >
      <StatePick to="races" label="State" id="state-pick-finance" />
      <MoneyFilter races={races.map((race) => ({ key: keyOf(race.office, race.district), label: race.office === "senate" ? "U.S. Senate" : race.short }))} sets={sets} />
      {repeatGivers.length > 0 ? (<Section headingId="h-pac" title={<>Political action committees (PACs) that gave to more than one {state.name} campaign</>} titleClassName="sec-t sm">
          <ul className="ruled-l" role="list">{repeatGivers.map((pac) => (<li key={pac.committeeId}><TextLink href={`/finance/committees/${pac.committeeId}`}>{pac.name}</TextLink></li>))}</ul> </Section>) : null}
      <SourceFooter summary="Sources"><p className="fnote"><ExtLink href={KY_BALLOT_SOURCES[2].url} icon>FEC candidate totals</ExtLink></p></SourceFooter> <p className="page-f"><ReportButton /><TextLink href="/sources">Where our facts come from</TextLink></p></PageShell>); }
