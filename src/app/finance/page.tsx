import { Section } from "@/components/page/Section";
import { PageShell } from "@/components/page/PageShell";
import { SourceFooter } from "@/components/page/SourceFooter";
import { pageMeta } from "@/lib/core/meta";
import Link from "next/link";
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
        title={<Link href={`/races/${race.raceId}?tab=money`}>{race.title}</Link>}
        className="sec [@media(max-width:760px)]:mt-[48px] [margin-top:var(--sec-gap)] [&_.sec-head_+_.sec]:mt-[32px] [&_.sec_+_.sec]:mt-[56px] [@media(max-width:760px)]:[&_.sec-head_+_.sec]:mt-[24px] [@media(max-width:760px)]:[&_.sec_+_.sec]:mt-[40px] [@media(max-width:760px)]:[body:has(.phead)_&]:mt-[24px] fin-r [@media(max-width:600px)]:[&_.tbl_th]:pr-[8px] [@media(max-width:600px)]:[&_.tbl_td]:pr-[8px] [@media(max-width:600px)]:[&_.tbl_.r]:pl-[8px] [@media(max-width:600px)]:[&_.tbl_.r]:pr-0 [@media(max-width:600px)]:[&_.tbl_thead_th]:text-[14px] [&_.sec-t_a]:[color:inherit] mt-[32px]"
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
          <ul className="ruled-l [&_li]:max-w-[none] [&_li]:[border-bottom:1px_solid_var(--border)] [&_li]:[padding:10px_0] [&_li]:min-h-[44px] [&_li]:flex [&_li]:items-center [border-top:1px_solid_var(--border)] mt-[12px]" role="list">
            {repeatGivers.map((pac) => (
              <li key={pac.committeeId}>
                <Link href={`/finance/committees/${pac.committeeId}`}>{pac.name}</Link>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      <SourceFooter summary="Sources">
        <p className="fnote text-[14px] mt-[10px] text-(--ink-2)">
          <ExtLink className="xl [&_.ic.xs]:w-[14px] [&_.ic.xs]:h-[14px] [&_.ic.xs]:ml-[4px] [&_.ic.xs]:[vertical-align:-2px] [&_.ic.xs]:flex-none" href={KY_BALLOT_SOURCES[2].url} icon>
            FEC candidate totals
          </ExtLink>
        </p>
      </SourceFooter>
      <p className="page-f [&_a]:min-h-[44px] [&_a]:inline-flex [&_a]:items-center flex flex-wrap [gap:8px_24px] items-center mt-[48px] pt-[24px] [border-top:1px_solid_var(--line)]">
        <ReportButton />
        <Link href="/sources">Where our facts come from</Link>
      </p>
    </PageShell>
  );
}

const sectionTitleClasses = [
  "sec-t [body:has(.crumbs,_.page-root)_&:not(.sm)]:[border-left:0] [body:has(.crumbs,_.page-root)_&:not(.sm)]:pl-0",
  "[body:has(.crumbs,_.page-root)_&]:[border-left-color:var(--red-600)]",
  "[body:has(.crumbs,_.page-root)_&]:[border-left:0] [body:has(.crumbs,_.page-root)_&]:pl-0",
  "[font:700_var(--fs-3)/1.2_var(--serif)] tracking-[-.01em] sm",
].join(" ");
