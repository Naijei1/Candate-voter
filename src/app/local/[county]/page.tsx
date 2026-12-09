import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Crumbs } from "@/components/tv/bits";
import { LocalOffices } from "@/components/tv/client/LocalOffices";
import { ExtLink } from "@/components/tv/ExtLink";
import { Icon } from "@/components/tv/Icon";
import { CountyGovernmentsSection } from "@/components/tv/LocalGovernments";
import { RaceRow } from "@/components/tv/RaceCard";
import { stateMap } from "@/lib/geo/state-maps";
import { LOCAL_CATEGORIES, countyOffices, countySlug, localOffices } from "@/lib/local/offices";
import { stateConfig, statePath } from "@/lib/states";
import { allRaces } from "@/lib/tv/people";

export const revalidate = 3600;

type PageProps = { params: Promise<{ county: string }> };

function countyFor(slug: string) {
  return stateMap().counties.find((county) => countySlug(county.name) === slug) ?? null;
}

export function generateStaticParams() {
  return stateMap().counties.map((county) => ({ county: countySlug(county.name) }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const county = countyFor((await params).county);
  if (!county) return { title: "County not found" };
  const state = stateConfig();
  return {
    alternates: { canonical: `/local/${countySlug(county.name)}` },
    title: `${county.name} County, ${state.name}: local races`,
    description: `The local offices ${county.name} County voters elect, the county clerk’s website and the federal races on this county’s ballot.`,
  };
}

export default async function CountyPage({ params }: PageProps) {
  const county = countyFor((await params).county);
  if (!county) notFound();
  const state = stateConfig();
  const map = stateMap();
  const taxonomy = localOffices(state.code);
  const offices = countyOffices(state.code, county.name);
  const races = allRaces(state);
  const senate = races.find((race) => race.office === "senate");
  const house = races.filter((race) => race.office === "house" && county.districts.includes(Number(race.district)));
  const clerkName = `${county.name} County Clerk`;

  return (
    <div className="wrap page-root">
      <Crumbs
        items={[
          { href: "/", label: "Home" },
          { href: statePath(state), label: "Election Map" },
          { href: "/local", label: "Local" },
          { label: `${county.name} County` },
        ]}
      />
      <div className="lc-head">
        <div>
          <h1 className="t-h1 pt">
            {county.name} County, {state.name}
          </h1>
          <p className="lede">Your local ballot: every office voters here elect.</p>
        </div>
      </div>

      <div className="lc-note">
        <p>
          <span className="soon">Coming next</span> Official county clerk ballots, with everyone running.
        </p>
        <p>
          Until then, the {clerkName}
          {county.clerk ? `, ${county.clerk},` : ""} has the official list.
        </p>
        <p className="lc-links">
          {county.clerkUrl ? (
            <ExtLink className="btn red sm" href={county.clerkUrl} icon>
              {clerkName}’s website
            </ExtLink>
          ) : null}
          <ExtLink className="btn ghost sm" href={state.voterInfo.href} icon>
            Where to vote
          </ExtLink>
        </p>
      </div>

      <section className="sec" aria-labelledby="h-local">
        <div className="sec-head">
          <div>
            <h2 id="h-local" className="sec-t">
              Local offices
            </h2>
            <p className="sec-sub">Which of these are on a given ballot depends on the year and where you live in the county.</p>
          </div>
        </div>
        <LocalOffices
          offices={offices}
          categories={LOCAL_CATEGORIES}
          last={
            county.clerkUrl ? (
              <ExtLink className="lo-more" href={county.clerkUrl}>
                <Icon name="plus" />
                <b>Every other race on this ballot</b>
                <span>Constables, special districts and more, from the {clerkName}.</span>
              </ExtLink>
            ) : null
          }
        />
      </section>

      <CountyGovernmentsSection code={state.code} countyName={county.name} stateName={state.name} />

      <section className="sec" aria-labelledby="h-fed">
        <div className="sec-head">
          <div>
            <h2 id="h-fed" className="sec-t">
              Federal races for {county.name} County
            </h2>
            <p className="sec-sub">
              U.S. Senate and {county.districts.length > 1 ? `U.S. House Districts ${county.districts.join(" and ")}. Your street address decides which House race is yours.` : `U.S. House District ${county.districts[0]}.`}
            </p>
          </div>
          <Link className="viewall" href={`/ballot?county=${encodeURIComponent(county.name)}`}>
            Make these my races
            <Icon name="right" size="sm" />
          </Link>
        </div>
        <div className="rlist">
          {senate ? <RaceRow race={senate} /> : null}
          {house.map((race) => (
            <RaceRow key={race.raceId} race={race} />
          ))}
        </div>
      </section>

      <p className="src">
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
      </p>
    </div>
  );
}
