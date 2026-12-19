import { TextLink } from "@/components/ui/TextLink";
import { Section } from "@/components/page/Section";
import { PageShell } from "@/components/page/PageShell";
import { SourceFooter } from "@/components/page/SourceFooter";
import { pageMeta } from "@/lib/core/meta";
import { MoneyFilter } from "@/components/tv/client/MoneyFilter";
import { ReportButton } from "@/components/tv/client/Report";
import { ExtLink } from "@/components/tv/ExtLink";
import { MoneyList } from "@/components/tv/MoneyList";
import { KY_BALLOT_SOURCES } from "@/lib/site/ky-ballot";
import { stateConfig } from "@/lib/states";
import { allRaces } from "@/lib/tv/people";
import { pacs } from "@/lib/tv/money";

export const metadata = pageMeta({
  title: "Finances",
  path: "/finance",
  description: "Who gives to Kentucky’s U.S. Senate and House campaigns, from Federal Election Commission reports.",
});
export const revalidate = 3600;

export default function FinancePage() {
  const state = stateConfig();
  const races = allRaces(state);
  const keyOf = (office: string, district?: string | null) => (office === "senate" ? "senate" : String(Number(district)));
  const sets = Object.fromEntries(
    races.map((race) => [
      keyOf(race.office, race.district),
      <Section
        key={race.raceId}
        headingId={`f-${race.raceId}`}
        title={<TextLink href={`/races/${race.raceId}?tab=money`}>{race.title}</TextLink>}
        className="sec [margin-top:var(--sec-gap)] fin-r mt-[32px]"
        titleClassName={sectionTitleClasses}
      >
        <MoneyList race={race} />
      </Section>,
    ]),
  );
  const repeatGivers = pacs().filter((pac) => new Set(pac.gifts.map((gift) => gift.candidateId)).size > 1);

  return (
    <PageShell
      title="Finances"
      lede="Who gives to each campaign. Campaigns report this to the Federal Election Commission (FEC)."
    >

      <MoneyFilter races={races.map((race) => ({ key: keyOf(race.office, race.district), label: race.office === "senate" ? "U.S. Senate" : race.short }))} sets={sets} />

      {repeatGivers.length > 0 ? (
        <Section headingId="h-pac" title={<>Political action committees (PACs) that gave to more than one {state.name} campaign</>} titleClassName={sectionTitleClasses}>
          <ul className="ruled-l [border-top:1px_solid_var(--border)] mt-[12px]" role="list">
            {repeatGivers.map((pac) => (
              <li key={pac.committeeId}>
                <TextLink href={`/finance/committees/${pac.committeeId}`}>{pac.name}</TextLink>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      <SourceFooter summary="Sources">
        <p className="fnote text-[14px] mt-[10px] text-(--ink-2)">
          <ExtLink className="xl" href={KY_BALLOT_SOURCES[2].url} icon>
            FEC candidate totals
          </ExtLink>
        </p>
      </SourceFooter>
      <p className="page-f flex flex-wrap [gap:8px_24px] items-center mt-[48px] pt-[24px] [border-top:1px_solid_var(--line)]">
        <ReportButton />
        <TextLink href="/sources">Where our facts come from</TextLink>
      </p>
    </PageShell>
  );
}

const sectionTitleClasses = "sec-t [font:700_var(--fs-3)/1.2_var(--serif)] tracking-[-.01em] sm";
