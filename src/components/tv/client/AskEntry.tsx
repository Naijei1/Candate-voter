"use client";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AskChat } from "@/components/chat";
import { Button } from "@/components/ui";
import { LocationControl, placePrompts } from "@/components/tv/client/LocationControl";
import { raceContext } from "@/lib/askContext";
import { stateFromParam, stateName } from "@/lib/client";
import { usePlace } from "@/lib/usePlace";

export function AskStateName() {
  const params = useSearchParams();
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  if (!ready) return "Ask about candidates, members of Congress, local offices and elections in all 50 states.";
  const race = raceContext(params?.get("race"));
  if (race) return `Ask about ${race.label}.`;
  const state = stateFromParam(params?.get("state"));
  if (!state) return "Ask about candidates, members of Congress, local offices and elections in all 50 states.";
  return `Ask about candidates, members of Congress, local offices and elections in ${stateName(state)}.`;
}

function AskPlaceStrip() {
  const locator = usePlace();
  return <LocationControl place={locator} />;
}

export function AskStrip({ raceLabel }: { raceLabel?: string }) {
  return (
    <div className="ask-strip">
      <h1 className="ask-h">AI Tool</h1>
      {raceLabel ? (
        <div className="ask-race-bar">
          <p className="ask-race-label">{raceLabel}</p>
          <Button variant="ghost" href="/ask">Ask about anything</Button>
        </div>
      ) : <AskPlaceStrip />}
    </div>
  );
}

export function AskEntry({ prompts, national }: { prompts: Record<string, string[]>; national: string[] }) {
  const params = useSearchParams();
  const locator = usePlace();
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const race = ready ? raceContext(params?.get("race")) : null;
  const urlState = ready ? stateFromParam(params?.get("state")) : null;
  const question = ready ? params?.get("q")?.trim().slice(0, 300) ?? "" : "";
  const pageWins = Boolean(urlState) && !locator.chosen;
  useEffect(() => {
    if (race || !locator.chosen || !urlState || typeof window === "undefined") return;
    const next = new URLSearchParams(window.location.search);
    next.delete("state");
    const query = next.toString();
    window.history.replaceState(null, "", query ? `${window.location.pathname}?${query}` : window.location.pathname);
  }, [locator.chosen, urlState, race]);
  const pageState = pageWins ? urlState ?? undefined : locator.place ? undefined : urlState ?? undefined;
  const promptPlace = pageWins ? null : locator.place;
  const promptState = pageWins ? urlState : promptPlace?.state ?? urlState;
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
      key={pageState ?? promptPlace?.state ?? "national"}
      variant="page"
      header={<AskStrip />}
      intro={<p className="ask-lede"><AskStateName /></p>}
      question={question}
      prompts={promptPlace ? placePrompts(promptPlace, prompts, national) : promptState ? (prompts[promptState] ?? national) : national}
      state={pageState}
      savedPlace={pageWins ? null : locator.place}
    />
  );
}
