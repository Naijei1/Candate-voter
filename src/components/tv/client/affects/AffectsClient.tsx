"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { Chip, ChipGroup } from "@/components/ui";
import { SourceText } from "@/components/tv/SourceText";
import { dayLabel } from "@/lib/client";
import { resolveAffectsPlace } from "@/lib/affects/actions";
import { filterLevel, rankActions, usedDetails } from "@/lib/affects/rank";
import { clearAffects, readAffects, writeAffects } from "@/lib/affects/storage";
import type { Action, DetailKey, Household, Level, PlaceResult } from "@/lib/affects/types";
import { ActionCard } from "./ActionCard";
import { Coverage } from "./Coverage";
import { HouseholdForm } from "./HouseholdForm";
import { LocationForm, keptLookupMessage } from "./LocationForm";

export function AffectsClient({ actions, checkedOn }: { actions: Action[]; checkedOn: string }) {
  const [zip, setZip] = useState("");
  const [street, setStreet] = useState("");
  const [household, setHousehold] = useState<Household>({});
  const [result, setResult] = useState<PlaceResult | null>(null);
  const [pending, setPending] = useState(false);
  const [level, setLevel] = useState<"all" | Level>("all");
  const [live, setLive] = useState("");
  const [keptError, setKeptError] = useState<string | null>(null);
  const [stored, setStored] = useState(false);
  const ticket = useRef(0);
  const householdRef = useRef(household);
  const resultRef = useRef(result);
  householdRef.current = household;
  resultRef.current = result;
  const used = useMemo(() => usedDetails(actions), [actions]);
  const ranked = useMemo(() => rankActions(actions, household), [actions, household]);
  const shown = filterLevel(ranked, level);
  const noted = shown.filter((action) => action.noted);
  const extra = shown.filter((action) => !action.noted);
  const counts = {
    all: actions.length,
    local: actions.filter((action) => action.level === "local").length,
    state: actions.filter((action) => action.level === "state").length,
    federal: actions.filter((action) => action.level === "federal").length,
  };
  const place = result?.ok ? result.place : null;
  const savedCount = Object.values(household).filter(Boolean).length;
  const canDelete = Boolean(stored || zip || street || place || savedCount);

  useEffect(() => {
    const saved = readAffects();
    if (!saved) return;
    setStored(true);
    setHousehold(saved.household);
    if (saved.place) {
      setZip(saved.place.zip);
      setResult({ ok: true, place: saved.place });
    }
  }, []);

  function persist(nextPlace: PlaceResult | null, nextHousehold: Household) {
    const keep = nextPlace?.ok ? nextPlace.place : resultRef.current?.ok ? resultRef.current.place : null;
    writeAffects({ place: keep, household: nextHousehold });
    setStored(Boolean(keep || Object.values(nextHousehold).some(Boolean)));
  }

  async function lookup() {
    const mine = ++ticket.current;
    setPending(true);
    setKeptError(null);
    const next = await resolveAffectsPlace({ zip, street: street.trim() || undefined }).catch(() => ({ ok: false as const, reason: "unavailable" as const }));
    if (mine !== ticket.current) return;
    setPending(false);
    const prev = resultRef.current;
    if (!next.ok && prev?.ok) {
      setKeptError(keptLookupMessage(next, prev.place.zip));
      persist(prev, householdRef.current);
      return;
    }
    setKeptError(null);
    setResult(next);
    persist(next, householdRef.current);
  }

  function changeDetail(key: DetailKey, value: string) {
    const next = { ...householdRef.current };
    if (value) next[key] = value;
    else delete next[key];
    householdRef.current = next;
    setHousehold(next);
    persist(resultRef.current, next);
  }

  function wipe() {
    ticket.current += 1;
    clearAffects();
    householdRef.current = {};
    resultRef.current = null;
    setZip("");
    setStreet("");
    setHousehold({});
    setResult(null);
    setPending(false);
    setLevel("all");
    setStored(false);
    setKeptError(null);
    setLive("Your details were deleted.");
    document.getElementById("aff-zip")?.focus();
  }

  return (
    <div className="wrap page-root detail-page aff">
      <LocationForm zip={zip} street={street} pending={pending} result={result} keptError={keptError} onZip={setZip} onStreet={setStreet} onSubmit={() => void lookup()} />
      <HouseholdForm household={household} used={used} savedCount={savedCount} canDelete={canDelete} onChange={changeDetail} onDelete={wipe} />
      <section className="aff-results" aria-labelledby="aff-results-h">
        <div className="frame">
          <div className="frame-b grid gap-3">
            <h2 id="aff-results-h">{place ? `Results for ZIP ${place.zip}` : "Recent federal laws"}</h2>
            <p>{actions.length} federal laws on record. Local and state decisions are not in our records yet.</p>
            <p>Laws that match your details come first, then laws with broad reach, then the newest.</p>
            <p className="muted">Records checked {dayLabel(checkedOn)}</p>
            <ChipGroup label="Show actions by level" wrap={false}>
              <Chip active={level === "all"} count={counts.all} onClick={() => setLevel("all")}>
                All
              </Chip>
              <Chip active={level === "local"} count={counts.local} onClick={() => setLevel("local")}>
                Local
              </Chip>
              <Chip active={level === "state"} count={counts.state} onClick={() => setLevel("state")}>
                State
              </Chip>
              <Chip active={level === "federal"} count={counts.federal} onClick={() => setLevel("federal")}>
                Federal
              </Chip>
            </ChipGroup>
          </div>
        </div>
        {noted.map((action) => (
          <ActionCard key={action.id} action={action} household={household} place={place} />
        ))}
        {extra.length ? (
          <div className="frame">
            <div className="frame-b">
              <h3>More laws on record</h3>
              <p>We have not checked a plain-language summary for these yet.</p>
            </div>
            <ul className="log-rows">
              {extra.map((action) => (
                <li key={action.id}>
                  <p>{action.officialTitle}</p>
                  <p className="muted">
                    {action.stage === "effect" ? "In effect" : "Passed"} · Signed into law {dayLabel(action.stageDate)}
                  </p>
                  <p className="flex flex-wrap gap-3">
                    {action.sources.map((source) => (
                      <SourceText key={source.href} href={source.href}>
                        {source.label}
                      </SourceText>
                    ))}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        <Coverage place={place} level={level} />
      </section>
      <p className="sr" aria-live="polite">
        {live}
      </p>
    </div>
  );
}
