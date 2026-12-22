import { Button, TextLink } from "@/components/ui";
import { SelectMenu } from "@/components/select-menu";
import type { StateRow } from "@/components/tv/client/StatesMap";
import type { useDistricts } from "@/lib/hooks";
import type { ReactNode } from "react";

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
      <TextLink href={row.href}>Open full state page →</TextLink>
    </div>
  );
}

export function DistrictPanel({
  map,
  retry,
  district,
  pick,
}: Pick<ReturnType<typeof useDistricts>, "map" | "retry"> & {
  district: string | null;
  pick: (id: string) => void;
}) {
  if (map === undefined) return <p role="status">Loading districts…</p>;
  if (!map)
    return (
      <p>
        We couldn’t load this district map. <Button onClick={retry}>Try again</Button>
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
      {selected && (
        <div key={selected.id} className="pane-in space-y-3" aria-live="polite">
          {selected.href && <TextLink href={selected.href}>{selected.label} race</TextLink>}
          {selected.candidates.length ? (
            <ul className="zm-people" role="list">
              {selected.candidates.map((person) => (
                <li key={person.id}>
                  <b>{person.name}</b>
                  <span className="muted">{person.party}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p>Candidates for {selected.label} are not in our records yet.</p>
          )}
        </div>
      )}
    </>
  );
}
