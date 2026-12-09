import type { Metadata } from "next";
import Link from "next/link";
import { Crumbs } from "@/components/tv/bits";
import { CountyJump } from "@/components/tv/client/CountyJump";
import { LocalOffices } from "@/components/tv/client/LocalOffices";
import { LocalGovernmentsSection } from "@/components/tv/LocalGovernments";
import { StatePick } from "@/components/tv/StatePick";
import { stateMap } from "@/lib/geo/state-maps";
import { LOCAL_CATEGORIES, countySlug, localOffices } from "@/lib/local/offices";
import { stateConfig, statePath } from "@/lib/states";

export const metadata: Metadata = { alternates: { canonical: "/local" }, title: "Local races" };
export const revalidate = 3600;

export default async function LocalPage() {
  const state = stateConfig();
  const counties = stateMap().counties.map((county) => ({ name: county.name, slug: countySlug(county.name) }));
  const taxonomy = localOffices(state.code);
  const offices = (taxonomy?.offices ?? []).filter((office) => !office.onlyCounty);
  const fayette = counties.find((county) => county.name === "Fayette")?.slug;
  return (
    <div className="wrap page-root">
      <Crumbs items={[{ href: "/", label: "Home" }, { href: statePath(state), label: "Election Map" }, { label: "Local" }]} />
      <h1 className="t-h1 pt">Local races in {state.name}</h1>
      <p className="lede">Pick your county to see the offices on your local ballot and your county clerk.</p>

      <div className="lc-note">
        <CountyJump counties={counties} initial={fayette} />
        <p>
          <span className="soon">Coming next</span> Official county clerk ballots, with everyone running.
        </p>
      </div>

      <section className="sec" aria-labelledby="h-types">
        <div className="sec-head">
          <div>
            <h2 id="h-types" className="sec-t">
              Offices {state.name} voters elect
            </h2>
            <p className="sec-sub">County, city, court, school and special district seats.</p>
          </div>
        </div>
        <LocalOffices offices={offices} categories={LOCAL_CATEGORIES} />
      </section>

      <LocalGovernmentsSection code={state.code} stateName={state.name} />

      <StatePick to="local" label="Local offices in another state" />

      <details className="srcd lc-all">
        <summary>All {counties.length} counties</summary>
        <ul className="lc-list" role="list">
          {counties.map((county) => (
            <li key={county.slug}>
              <Link href={`/local/${county.slug}`}>{county.name}</Link>
            </li>
          ))}
        </ul>
      </details>

      <p className="src">Office list: Elected Offices by State{taxonomy?.sources.length ? ` (${taxonomy.sources.join(", ").toLowerCase()})` : ""}.</p>
    </div>
  );
}
