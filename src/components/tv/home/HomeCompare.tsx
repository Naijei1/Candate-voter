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
    <section className="hs [@media(max-width:760px)]:[padding:var(--sec-gap)_0] [&_+_.hs]:[border-top:0] [&:nth-of-type(odd)]:[background:none] hs-cmp [background:var(--band)] [&_.cp-box]:[background:var(--surface-raised)] relative py-[96px]" id="compare" aria-labelledby="h-compare">
      <div className="wrap [@media(max-width:760px)]:[padding-inline:16px] [margin:0_auto] [max-width:calc(var(--content)_+_2_*_var(--gutter))] [padding-inline:var(--gutter)] [&.page-top]:[padding-top:var(--page-top)] [&.page-top_>_h1:first-child]:mt-0 [&.page-top_>_.crumbs_+_h1]:mt-0">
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
