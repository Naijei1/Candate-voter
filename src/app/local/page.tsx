import { TextLink } from "@/components/ui/TextLink";
import { PageShell } from "@/components/page/PageShell";
import { SourceFooter } from "@/components/page/SourceFooter";
import { pageMeta } from "@/lib/core/meta";
import { NextNote } from "@/components/ui/Guide";
import { CountyJump } from "@/components/tv/client/CountyJump";
import { LocalOffices } from "@/components/tv/client/LocalOffices";
import { LocalGovernmentsSection } from "@/components/tv/LocalGovernments";
import { StatePick } from "@/components/tv/StatePick";
import { stateMap } from "@/lib/geo/state-maps";
import { LOCAL_CATEGORIES, countySlug, localOffices } from "@/lib/local/offices";
import { stateConfig, statePath } from "@/lib/states";

export const metadata = pageMeta({ title: "Local races", path: "/local" });
export const revalidate = 3600;

export default async function LocalPage() {
  const state = stateConfig();
  const counties = stateMap().counties.map((county) => ({ name: county.name, slug: countySlug(county.name) }));
  const taxonomy = localOffices(state.code);
  const offices = (taxonomy?.offices ?? []).filter((office) => !office.onlyCounty);
  const fayette = counties.find((county) => county.name === "Fayette")?.slug;
  return (
    <PageShell
      title={<>Local races in {state.name}</>}
      crumbs={[{ href: "/", label: "Home" }, { href: statePath(state), label: "Election Map" }, { label: "Local" }]}
      lede="Pick your county to see the offices on your local ballot and your county clerk."
    >

      <div className="lc-note grid gap-[8px] mt-[24px] p-0 rounded-none [background:none] [border:0] max-w-[none]">
        <CountyJump counties={counties} initial={fayette} />
        <NextNote>Official county clerk ballots, with everyone running.</NextNote>
      </div>

      <section className="sec [margin-top:var(--sec-gap)]" aria-labelledby="h-types">
        <div className="sec-head flex [align-items:flex-end] justify-between gap-[16px] mb-[24px]">
          <div>
            <h2 id="h-types" className="sec-t [font:700_var(--fs-3)/1.2_var(--serif)] tracking-[-.01em]">Offices {state.name} voters elect</h2>
            <p className="sec-sub text-(--text-muted) text-(--ink-2) mt-[6px] max-w-[64ch]">County, city, court, school and special district seats.</p>
          </div>
        </div>
        <LocalOffices offices={offices} categories={LOCAL_CATEGORIES} />
      </section>

      <LocalGovernmentsSection code={state.code} stateName={state.name} />

      <StatePick to="local" label="Local offices in another state" />

      <details className="srcd max-w-[none] mt-[32px]">
        <summary>All {counties.length} counties</summary>
        <ul className="lc-list grid grid-cols-[repeat(6,_minmax(0,_1fr))] [gap:0_16px] mt-[12px]" role="list">
          {counties.map((county) => (
            <li key={county.slug}><TextLink href={`/local/${county.slug}`}>{county.name}</TextLink></li>
          ))}
        </ul>
      </details>

      <SourceFooter>Office list: Elected Offices by State{taxonomy?.sources.length ? ` (${taxonomy.sources.join(", ").toLowerCase()})` : ""}.</SourceFooter>
    </PageShell>
  );
}
