"use client";
import { useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { AskChat } from "@/components/chat";
import { LocationControl, placePrompts } from "@/components/tv/client/LocationControl";
import { stateFromParam, stateName } from "@/lib/client";
import { usePlace } from "@/lib/usePlace";

export function AskStateName() {
  const state = stateFromParam(useSearchParams()?.get("state"));
  if (!state) return "Ask about candidates, members of Congress, local offices and elections in all 50 states.";
  return `Ask about candidates, members of Congress, local offices and elections in ${stateName(state)}.`;
}

export function AskEntry({ prompts, national }: { prompts: Record<string, string[]>; national: string[] }) {
  const params = useSearchParams();
  const locator = usePlace();
  const urlState = stateFromParam(params?.get("state"));
  const question = params?.get("q")?.trim().slice(0, 300) ?? "";
  const pageWins = Boolean(urlState) && !locator.chosen;
  useEffect(() => {
    if (!locator.chosen || !urlState || typeof window === "undefined") return;
    const next = new URLSearchParams(window.location.search);
    next.delete("state");
    const query = next.toString();
    window.history.replaceState(null, "", query ? `${window.location.pathname}?${query}` : window.location.pathname);
  }, [locator.chosen, urlState]);
  const pageState = pageWins ? urlState ?? undefined : locator.place ? undefined : urlState ?? undefined;
  const promptPlace = pageWins ? null : locator.place;
  const promptState = pageWins ? urlState : promptPlace?.state ?? urlState;
  return (
    <>
      <LocationControl place={locator} />
      <AskChat
        question={question}
        prompts={promptPlace ? placePrompts(promptPlace, prompts, national) : promptState ? (prompts[promptState] ?? national) : national}
        state={pageState}
        savedPlace={pageWins ? null : locator.place}
      />
    </>
  );
}
