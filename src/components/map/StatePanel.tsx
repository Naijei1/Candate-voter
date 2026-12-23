import { Button } from "@/components/ui";
import { SelectMenu } from "@/components/select-menu";
import type { StateRow } from "@/components/tv/client/StatesMap";
import type { useDistricts } from "@/lib/hooks";
import type { ReactNode } from "react";
import { PanelExit, RaceBlock } from "./PanelParts";

export function StatePanel({
  row,
  id,
  back,
  children,
}: {
  row: StateRow;
  id: string;
  back: () => void;
  children: ReactNode;
}) {
  return (
    <div className="space-y-4">
      <Button className="zm-back" variant="ghost" onClick={back}>
        ← All 50 states
      </Button>
      <h2 tabIndex={-1} id={id + "-heading"}>
        {row.name}
      </h2>
      <p>
        {row.covered ? "Full ballot guide" : "Members of Congress, federal filings and local offices"} ·{" "}
        {row.houseDistricts} U.S. House {row.houseDistricts === 1 ? "district" : "districts"}
      </p>
      {children}
      <PanelExit href={row.href} name={row.name} />
    </div>
  );
}

export function DistrictPanel({
  map,
  retry,
  district,
  pick,
  profiles,
}: Pick<ReturnType<typeof useDistricts>, "map" | "retry"> & {
  district: string | null;
  pick: (id: string) => void;
  profiles: boolean;
}) {
  if (map === undefined) return <p role="status">Loading districts…</p>;
  if (!map)
    return (
      <p>
        We couldn’t load this district map. <Button variant="primary" onClick={retry}>Try again</Button>
      </p>
    );
  const selected = map.regions.find((region) => region.id === district);
  return (
    <>
      <SelectMenu
        label="U.S. House district"
        value={district ?? ""}
        onChange={pick}
        options={[
          ...(!district ? [{ label: "Choose a district", value: "" }] : []),
          ...map.regions.map(({ label, id }) => ({ label, value: id })),
        ]}
      />
      {selected ? (
        <div key={selected.id} className="pane-in space-y-3" aria-live="polite">
          <RaceBlock
            title={"U.S. House, " + selected.label}
            href={selected.href || null}
            cta={"View " + selected.label + " race"}
            people={selected.candidates.map((person) => ({
              id: person.id,
              name: person.name,
              partyTag: person.party,
              href: profiles ? "/candidates/" + person.id : undefined,
            }))}
            empty={"Candidates for " + selected.label + " are not in our records yet."}
          />
        </div>
      ) : (
        <p className="muted">Choose a district to see who’s running.</p>
      )}
    </>
  );
}
