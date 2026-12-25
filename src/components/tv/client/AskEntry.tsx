"use client";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AskChat } from "@/components/chat";
import { Button } from "@/components/ui";
import { LocationControl, placePrompts } from "@/components/tv/client/LocationControl";
import { askPlaceIntro, raceContext } from "@/lib/askContext";
import { stateFromParam } from "@/lib/client";
import { usePlace, type PlaceController } from "@/lib/usePlace";
import type { ShapeMap } from "@/components/tv/client/StatePickerMap";

export function AskStrip({ raceLabel, place, map, selected }: { raceLabel?: string; place?: PlaceController; map?: ShapeMap; selected?: string | null }) {
  return (
    <div className="ask-strip">
      <h1 className="ask-h">AI Tool</h1>
      {raceLabel ? (
        <div className="ask-race-bar">
          <p className="ask-race-label">{raceLabel}</p>
          <Button variant="ghost" href="/ask">Ask about anything</Button>
        </div>
      ) : place && map ? <LocationControl place={place} map={map} selected={selected} /> : null}
    </div>
  );
}

function clearAskUrlState() {
  if (typeof window === "undefined") return;
  const next = new URLSearchParams(window.location.search);
  if (!next.has("state")) return;
  next.delete("state");
  const query = next.toString();
  window.history.replaceState(null, "", query ? `${window.location.pathname}?${query}` : window.location.pathname);
}

export function AskEntry({ prompts, national, map }: { prompts: Record<string, string[]>; national: string[]; map: ShapeMap }) {
  const params = useSearchParams();
  const locator = usePlace();
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const race = ready ? raceContext(params?.get("race")) : null;
  const urlState = ready ? stateFromParam(params?.get("state")) : null;
  const question = ready ? params?.get("q")?.trim().slice(0, 300) ?? "" : "";
  const pageWins = Boolean(urlState) && !locator.chosen;
  useEffect(() => {
    if (race || !locator.chosen || !urlState) return;
    clearAskUrlState();
  }, [locator.chosen, urlState, race]);
  const pageState = pageWins ? urlState ?? undefined : locator.place ? undefined : urlState ?? undefined;
  const promptPlace = pageWins ? null : locator.place;
  const promptState = pageWins ? urlState : promptPlace?.state ?? urlState;
  const selected = pageWins ? urlState : locator.place?.state ?? urlState;
  const place = {
    ...locator,
    disconnect() {
      locator.disconnect();
      clearAskUrlState();
    },
  };
  if (race) {
    return (
      <AskChat
        key={race.key}
        variant="page"
        header={<AskStrip raceLabel={race.label} />}
        intro={<p className="ask-lede">Ask about {race.label}.</p>}
        question={question}
        prompts={race.prompts}
        state={race.state}
        raceId={race.raceId}
        place={race.label}
      />
    );
  }
  return (
    <AskChat
      key="general"
      variant="page"
      header={<AskStrip place={place} map={map} selected={selected} />}
      intro={<p className="ask-lede">{askPlaceIntro(promptPlace?.state ?? urlState)}</p>}
      question={question}
      prompts={promptPlace ? placePrompts(promptPlace, prompts, national) : promptState ? (prompts[promptState] ?? national) : national}
      state={pageState}
      savedPlace={pageWins ? null : locator.place}
    />
  );
}
