import { Section, PageShell, SourceFooter } from "@/components/page"; import { TextLink } from "@/components/ui/TextLink"; import { pageMeta } from "@/lib/core/index";
import { NextNote } from "@/components/ui/Guide"; import { CountyJump, LocalOffices } from "@/components/tv/client/Maps"; import { LocalGovernmentsSection } from "@/components/tv/LocalGovernments";
import { StatePick } from "@/components/tv/StateExplorer"; import { stateMap } from "@/lib/geo/index"; import { LOCAL_CATEGORIES, localOffices } from "@/lib/local/index";
import { countySlug } from "@/lib/local/slug"; import { stateConfig, statePath } from "@/lib/states";
export const metadata = pageMeta({ title: "Local races", path: "/local" });
export const revalidate = 3600;
export default async function LocalPage() { const state = stateConfig(); const counties = stateMap().counties.map((county) => ({ name: county.name, slug: countySlug(county.name) })); const taxonomy = localOffices(state.code); const offices = (taxonomy?.offices ?? []).filter((office) => !office.onlyCounty);
  const fayette = counties.find((county) => county.name === "Fayette")?.slug;
  return (<PageShell title={<>Local races in {state.name}</>} crumbs={[{ href: "/", label: "Home" }, { href: statePath(state), label: "Election Map" }, { label: "Local" }]} lede="Pick your county to see the offices on your local ballot and your county clerk." >
      <div className="grid gap-2 mt-6 p-0 rounded-none"><CountyJump counties={counties} initial={fayette} /><NextNote>Official county clerk ballots, with everyone running.</NextNote></div>
      <Section grouped headingId="h-types" title={<>Offices {state.name} voters elect</>} sub="County, city, court, school and special district seats."> <LocalOffices offices={offices} categories={LOCAL_CATEGORIES} /> </Section> <LocalGovernmentsSection code={state.code} stateName={state.name} />
      <StatePick to="local" label="Local offices in another state" /> <details className="srcd mt-8"> <summary>All {counties.length} counties</summary>
        <ul className="grid md:grid-cols-6 gap-3 mt-3" role="list">{counties.map((county) => (<li key={county.slug}><TextLink href={`/local/${county.slug}`}>{county.name}</TextLink></li>))}</ul> </details>
      <SourceFooter>Office list: Elected Offices by State{taxonomy?.sources.length ? ` (${taxonomy.sources.join(", ").toLowerCase()})` : ""}.</SourceFooter></PageShell>); }
