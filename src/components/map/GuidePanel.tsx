import { ExtLink } from "@/components/tv/ExtLink";
import { Button, Chip, Select, Tabs as UiTabs, buttonClass } from "@/components/ui";
import { countySlug, mapLevels } from "@/lib/client";
import type { Level } from "@/lib/hooks";
import type { GeoRegion } from "@/lib/region";
import type { ElectionMapData } from "@/lib/view";
import { PanelPeople, RaceBlock } from "./PanelParts";

export function GuidePanel({
  data,
  base,
  panelId,
  regions,
  active,
  onDistrict,
  level,
  onLevel,
  fed,
  onFed,
  county,
  onCounty,
}: {
  data: ElectionMapData;
  base: string;
  panelId: string;
  regions: readonly GeoRegion[];
  active: string | null;
  onDistrict: (id: string) => void;
  level: Level;
  onLevel: (id: Level) => void;
  fed: "house" | "senate";
  onFed: (id: "house" | "senate") => void;
  county: string;
  onCounty: (id: string) => void;
}) {
  const picked = data.districts.find((row) => row.code === active?.slice(3));
  const region = regions.find((row) => row.id === active);
  const pickedCounty = data.counties.find((row) => row.fips === county);
  return (
    <>
      <UiTabs idBase={base} label="Level of government" tabs={mapLevels} value={level} onChange={(id) => onLevel(id as Level)} panelId={panelId} />
      <div key={level} className="pane-in space-y-4" id={panelId} role="tabpanel" aria-labelledby={base + "-tab-" + level} aria-live="polite">
        {level === "federal" && <>
          <div className="flex flex-wrap gap-3" role="group" aria-label="Federal races">
            <Chip active={fed === "house"} onClick={() => onFed("house")}>House districts</Chip>
            <Chip active={fed === "senate"} onClick={() => onFed("senate")}>Senate race</Chip>
          </div>
          <div key={fed} className="pane-in space-y-4">
            {fed === "house" && <>
              <Select
                label="U.S. House district"
                value={active ?? ""}
                onChange={onDistrict}
                options={[
                  ...(!active ? [{ value: "", label: "Choose a district" }] : []),
                  ...regions.map((row) => ({ value: row.id, label: row.label })),
                ]}
              />
              {picked && region
                ? <RaceBlock
                    title={picked.title}
                    href={picked.raceId ? "/races/" + picked.raceId : null}
                    cta={"View " + region.label + " race"}
                    people={picked.people}
                    empty={"Candidates for " + region.label + " are not in our records yet."}
                  />
                : <p className="muted">Choose a district to see who’s running.</p>}
            </>}
            {fed === "senate" && data.senate && <>
              <RaceBlock
                title={data.senate.title + ", " + data.state.cycle}
                note={data.senate.subtitle}
                href={"/races/" + data.senate.raceId}
                cta="View U.S. Senate race"
                people={data.senate.people}
                empty="Candidates for U.S. Senate are not in our records yet."
              />
              <h3>Senators now</h3>
              <PanelPeople people={data.senators} columns label="Senators now" />
            </>}
          </div>
        </>}
        {level === "officers" && <>
          <h3>Statewide officers</h3>
          <p className="muted">Next election: November 2027. Candidate filings for 2027 are not in our records yet.</p>
          <Button variant="primary" fullWidth href={`/states/${data.state.code.toLowerCase()}#statewide`} trailingIcon="arrow">See who holds office now</Button>
          <PanelPeople people={data.officers} columns label="Statewide officers" />
        </>}
        {level === "local" && pickedCounty && <>
          <div className="field">
            <Select
              label="County"
              id={base + "-county"}
              value={county}
              onChange={onCounty}
              options={data.counties.map((row) => ({ value: row.fips, label: row.name }))}
            />
          </div>
          <h3>{pickedCounty.name} County</h3>
          <p className="muted">Votes for U.S. Senate and {pickedCounty.districts.length > 1 ? `U.S. House Districts ${pickedCounty.districts.join(" and ")}` : `U.S. House District ${pickedCounty.districts[0]}`}.</p>
          <p>Local candidates, such as school board, jailer, clerk and mayor, are not in our records yet.</p>
          <Button variant="primary" fullWidth href={"/local/" + countySlug(pickedCounty.name)} trailingIcon="arrow">View {pickedCounty.name} County’s local offices</Button>
          <div className="panel-more">
            <Button variant="secondary" fullWidth href={"/ballot?county=" + encodeURIComponent(pickedCounty.name)}>See federal races</Button>
            {pickedCounty.clerkUrl ? <ExtLink className={buttonClass({ variant: "secondary", fullWidth: true })} icon href={pickedCounty.clerkUrl}>County clerk</ExtLink> : null}
          </div>
        </>}
      </div>
    </>
  );
}
