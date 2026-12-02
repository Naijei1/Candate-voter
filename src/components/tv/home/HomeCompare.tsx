import { stateConfig } from "@/lib/states";
import { compareRaces } from "@/lib/tv/home";
import { eyebrow, section } from "@/lib/tv/nav";
import { ComparePreview } from "../client/home/ComparePreview";
import { SectionLead } from "./SectionLead";

/** Section 7: two candidates face to face, issue by issue, in their own sourced words. */
export function HomeCompare({ lead = true }: { lead?: boolean }) {
  const state = stateConfig();
  const data = compareRaces(state);
  const initial = data.races.find((race) => race.raceId === `${state.cycle}-house-${state.code}-01`)?.raceId ?? data.races[0]?.raceId ?? "";
  if (data.races.length === 0) return null;
  return (
    <section className="hs hs-cmp" id="compare" aria-labelledby="h-compare">
      <div className="wrap">
        {lead ? (
          <SectionLead id="h-compare" eyebrow={eyebrow("compare")} title="Face to face. Issue by issue." center more={{ href: section("compare").href, label: "Compare any two" }}>
            What each candidate said on the same five issues, side by side, with the source for every line.
          </SectionLead>
        ) : (
          <h2 id="h-compare" className="sr">
            Compare two candidates
          </h2>
        )}
        <ComparePreview issues={data.issues} races={data.races} initial={initial} />
      </div>
    </section>
  );
}
