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
    <div className="wrap [@media(max-width:760px)]:[padding-inline:16px] [margin:0_auto] [max-width:calc(var(--content)_+_2_*_var(--gutter))] [padding-inline:var(--gutter)] [&.page-top]:[padding-top:var(--page-top)] [&.page-top_>_h1:first-child]:mt-0 [&.page-top_>_.crumbs_+_h1]:mt-0 page-root [@media(min-width:761px)]:pt-[32px] [@media(max-width:600px)]:[&_.sec-head]:flex-wrap [@media(max-width:600px)]:[&_.sec-head]:items-start [@media(max-width:760px)]:[&:has(.nf)_>_.lede]:mt-[8px]">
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
          <h1 className="t-h1 [&.pt]:mt-[8px] [@media(max-width:760px)]:text-[36px] [@media(max-width:760px)]:[body:has(.chead)_&.pt]:text-[28px] [@media(max-width:760px)]:[body:has(.chead)_&.pt]:pt-[12px] [text-wrap:balance] text-(--text) [font:700_var(--fs-5)/1.15_var(--serif)] tracking-[-.02em] pt [p&]:text-[16px] [p&]:leading-[1.45] [&:has(~_.pmore[open])]:hidden font-semibold [&.rep]:text-(--text) [&.dem]:text-(--text) [&.ind]:text-(--text) [&.oth]:text-(--text) [&.wi]:text-(--text) [&.lib]:text-(--text) [&.kp]:text-(--text)">
            {county.name} County, {state.name}
          </h1>
          <p className="lede text-[18px] text-(--text-muted) mt-[12px] max-w-[62ch] [@media(max-width:760px)]:text-[18px] [@media(max-width:760px)]:[body:has(.chead)_&]:text-[16px] [@media(max-width:760px)]:[body:has(.chead)_&]:[margin-block:4px_8px] [@media(min-width:761px)]:text-[18px] [&.sm]:text-[16px] [&.sm]:mt-0 [&.sm]:mb-[16px]">Your local ballot: every office voters here elect.</p>
        </div>
      </div>

      <div className="lc-note grid gap-[8px] mt-[24px] p-0 rounded-none [background:none] [border:0] [&_p]:text-(--text) [&_.cj]:mb-[6px] max-w-[none] [&_.next-note]:[border:0] [&_.next-note]:p-0 [&_.next-note]:m-0 [&_p]:max-w-[none]">
        <NextNote>Official county clerk ballots, with everyone running.</NextNote>
        <p>
          Until then, the {clerkName}
          {county.clerk ? `, ${county.clerk},` : ""} has the official list.
        </p>
        <p className="lc-links [@media(max-width:600px)]:[&_.ui-btn]:w-full flex flex-wrap gap-[10px] mt-[6px]">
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

      <section className={sectionClasses} aria-labelledby="h-local">
        <div className="sec-head flex [align-items:flex-end] justify-between gap-[16px] mb-[24px]">
          <div>
            <h2 id="h-local" className={sectionTitleClasses}>
              Local offices
            </h2>
            <p className="sec-sub text-(--text-muted) [@media(min-width:761px)]:text-[16px] text-(--ink-2) mt-[6px] max-w-[64ch]">Which of these are on a given ballot depends on the year and where you live in the county.</p>
          </div>
        </div>
        <LocalOffices
          offices={offices}
          categories={LOCAL_CATEGORIES}
          last={
            county.clerkUrl ? (
              <ExtLink className="lo-more [&:hover]:[background:rgb(var(--fg-rgb)_/_5%)] [&_span]:text-[14px] [&_span]:text-(--text-muted) flex flex-col items-center justify-center gap-[6px] h-full min-h-[140px] p-[18px] text-center text-(--text) no-underline rounded-[12px]" href={county.clerkUrl}>
                <Icon name="plus" />
                <b>Every other race on this ballot</b>
                <span>Constables, special districts and more, from the {clerkName}.</span>
              </ExtLink>
            ) : null
          }
        />
      </section>

      <CountyGovernmentsSection code={state.code} countyName={county.name} stateName={state.name} />

      <section className={sectionClasses} aria-labelledby="h-fed">
        <div className="sec-head flex [align-items:flex-end] justify-between gap-[16px] mb-[24px]">
          <div>
            <h2 id="h-fed" className={sectionTitleClasses}>
              Federal races for {county.name} County
            </h2>
            <p className="sec-sub text-(--text-muted) [@media(min-width:761px)]:text-[16px] text-(--ink-2) mt-[6px] max-w-[64ch]">
              U.S. Senate and {county.districts.length > 1 ? `U.S. House Districts ${county.districts.join(" and ")}. Your street address decides which House race is yours.` : `U.S. House District ${county.districts[0]}.`}
            </p>
          </div>
          <Link className="viewall" href={`/ballot?county=${encodeURIComponent(county.name)}`}>
            Make these my races
            <Icon name="right" size="sm" />
          </Link>
        </div>
        <div className="rlist flex flex-col [border:0] rounded-none [background:none] overflow-hidden [&_>_*_+_*]:[border-top:1px_solid_var(--line)] [&_[hidden]]:hidden [&_.rrow.sr-row]:grid-cols-[48px_1fr_24px] [border-top:1px_solid_var(--border)] [border-bottom:1px_solid_var(--border)] [body:has(.crumbs,_.page-root)_&]:[border:0] [body:has(.crumbs,_.page-root)_&]:[border-top:1px_solid_var(--border)] [body:has(.crumbs,_.page-root)_&]:[border-bottom:1px_solid_var(--border)] [body:has(.crumbs,_.page-root)_&]:rounded-none [body:has(.crumbs,_.page-root)_&]:[background:none] [&_.rrow]:[padding-inline:0]">
          {senate ? <RaceRow race={senate} /> : null}
          {house.map((race) => (
            <RaceRow key={race.raceId} race={race} />
          ))}
        </div>
      </section>

      <p className="src text-[16px] text-(--ink-2) mt-[16px] [&_a]:text-(--ink-2) [&_.ck]:text-(--ink) [&_.ck]:font-semibold [@media(max-width:760px)]:text-[16px] max-w-[none]">
        Office list: Elected Offices by State{taxonomy?.sources.length ? ` (${taxonomy.sources.join(", ").toLowerCase()})` : ""}.
        {map.clerkSource ? (
          <>
            {" "}
            County clerk:{" "}
            <ExtLink className="xl [&_.ic.xs]:w-[14px] [&_.ic.xs]:h-[14px] [&_.ic.xs]:ml-[4px] [&_.ic.xs]:[vertical-align:-2px] [&_.ic.xs]:flex-none" href={map.clerkSource} icon>
              State Board of Elections county clerk list
            </ExtLink>
            .
          </>
        ) : null}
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
