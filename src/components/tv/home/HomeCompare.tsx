import { stateConfig } from "@/lib/states";
import { compareRaces } from "@/lib/tv/home";
import { section } from "@/lib/tv/nav";
import { ComparePreview } from "../client/home/ComparePreview";
import { SectionLead } from "./SectionLead";

export function HomeCompare({ lead = true }: { lead?: boolean }) {
  const state = stateConfig();
  const data = compareRaces(state);
  const initial = data.races.find((race) => race.raceId === `${state.cycle}-house-${state.code}-01`)?.raceId ?? data.races[0]?.raceId ?? "";
  if (data.races.length === 0) return null;
  return (
    <section className="hs hs-cmp [background:var(--band)] relative py-[96px]" id="compare" aria-labelledby="h-compare">
      <div className="wrap [margin:0_auto] [max-width:calc(var(--content)_+_2_*_var(--gutter))] [padding-inline:var(--gutter)]">
        {lead ? (
          <SectionLead id="h-compare" title="Compare two candidates" more={{ href: section("compare").href, label: "Compare any two" }}>
            What each candidate said on the same five issues, side by side, with the source for every line.
          </SectionLead>
        ) : (
          <h2 id="h-compare" className="sr">Compare two candidates</h2>
        )}
        <ComparePreview issues={data.issues} races={data.races} initial={initial} />
      </div>
    </section>
  );
}
