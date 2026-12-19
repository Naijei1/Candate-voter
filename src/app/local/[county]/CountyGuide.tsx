import { Section, sectionClasses, sectionTitleClasses } from "@/components/page/Section";
import { SourceFooter } from "@/components/page/SourceFooter";
import { buttonClass } from "@/components/ui";
import Link from "next/link";
import { Crumbs, NextNote } from "@/components/ui/Guide";
import { LocalOffices } from "@/components/tv/client/LocalOffices";
import { ExtLink } from "@/components/tv/ExtLink";
import { Icon } from "@/components/ui/Icon";
import { CountyGovernmentsSection } from "@/components/tv/LocalGovernments";
import { RaceRow } from "@/components/tv/RaceCard";
import { stateMap } from "@/lib/geo/state-maps";
import { LOCAL_CATEGORIES, countyOffices, localOffices } from "@/lib/local/offices";
import { stateConfig, statePath } from "@/lib/states";
import { allRaces } from "@/lib/tv/people";

export function CountyGuide({ county }: { county: ReturnType<typeof stateMap>["counties"][number] }) {
  const state = stateConfig();
  const map = stateMap();
  const taxonomy = localOffices(state.code);
  const offices = countyOffices(state.code, county.name);
  const races = allRaces(state);
  const senate = races.find((race) => race.office === "senate");
  const house = races.filter((race) => race.office === "house" && county.districts.includes(Number(race.district)));
  const clerkName = `${county.name} County Clerk`;

  return (
    <div className="wrap [margin:0_auto] [max-width:calc(var(--content)_+_2_*_var(--gutter))] [padding-inline:var(--gutter)] page-root">
      <Crumbs
        items={[
          { href: "/", label: "Home" },
          { href: statePath(state), label: "Election Map" },
          { href: "/local", label: "Local" },
          { label: `${county.name} County` },
        ]}
      />
      <div className="flex flex-wrap [align-items:flex-end] justify-between gap-[16px]">
        <div>
          <h1 className="t-h1 [text-wrap:balance] text-(--text) [font:700_var(--fs-5)/1.15_var(--serif)] tracking-[-.02em] pt font-semibold">
            {county.name} County, {state.name}
          </h1>
          <p className="lede text-[18px] text-(--text-muted) mt-[12px] max-w-[62ch]">Your local ballot: every office voters here elect.</p>
        </div>
      </div>

      <div className="lc-note grid gap-[8px] mt-[24px] p-0 rounded-none [background:none] [border:0] max-w-[none]">
        <NextNote>Official county clerk ballots, with everyone running.</NextNote>
        <p>
          Until then, the {clerkName}
          {county.clerk ? `, ${county.clerk},` : ""} has the official list.
        </p>
        <p className="lc-links flex flex-wrap gap-[10px] mt-[6px]">
          {county.clerkUrl ? (
            <ExtLink className={buttonClass({variant:"primary",size:"sm"})} href={county.clerkUrl} icon>
              {clerkName}’s website
            </ExtLink>
          ) : null}
          <ExtLink className={buttonClass({variant:"ghost",size:"sm"})} href={state.voterInfo.href} icon>
            Where to vote
          </ExtLink>
        </p>
      </div>

      <Section
        grouped
        headingId="h-local"
        title="Local offices"
        sub="Which of these are on a given ballot depends on the year and where you live in the county."
      >
        <LocalOffices
          offices={offices}
          categories={LOCAL_CATEGORIES}
          last={
            county.clerkUrl ? (
              <ExtLink className="lo-more flex flex-col items-center justify-center gap-[6px] h-full min-h-[140px] p-[18px] text-center text-(--text) no-underline rounded-card" href={county.clerkUrl}>
                <Icon name="plus" />
                <b>Every other race on this ballot</b>
                <span>Constables, special districts and more, from the {clerkName}.</span>
              </ExtLink>
            ) : null
          }
        />
      </Section>

      <CountyGovernmentsSection code={state.code} countyName={county.name} stateName={state.name} />

      <section className={sectionClasses} aria-labelledby="h-fed">
        <div className="sec-head flex [align-items:flex-end] justify-between gap-[16px] mb-[24px]">
          <div>
            <h2 id="h-fed" className={sectionTitleClasses}>
              Federal races for {county.name} County
            </h2>
            <p className="sec-sub text-(--text-muted) text-(--ink-2) mt-[6px] max-w-[64ch]">
              U.S. Senate and {county.districts.length > 1 ? `U.S. House Districts ${county.districts.join(" and ")}. Your street address decides which House race is yours.` : `U.S. House District ${county.districts[0]}.`}
            </p>
          </div>
          <Link className="viewall" href={`/ballot?county=${encodeURIComponent(county.name)}`}>
            Make these my races
            <Icon name="right" size="sm" />
          </Link>
        </div>
        <div className="rlist flex flex-col [border:0] rounded-none [background:none] overflow-hidden [border-top:1px_solid_var(--border)] [border-bottom:1px_solid_var(--border)]">
          {senate ? <RaceRow race={senate} /> : null}
          {house.map((race) => (
            <RaceRow key={race.raceId} race={race} />
          ))}
        </div>
      </section>

      <SourceFooter>
        Office list: Elected Offices by State{taxonomy?.sources.length ? ` (${taxonomy.sources.join(", ").toLowerCase()})` : ""}.
        {map.clerkSource ? (
          <>
            {" "}
            County clerk:{" "}
            <ExtLink className="xl" href={map.clerkSource} icon>
              State Board of Elections county clerk list
            </ExtLink>
            .
          </>
        ) : null}
      </SourceFooter>
    </div>
  );
}
