"use client";
import { useSearchParams } from "next/navigation";
import { AskChat } from "@/components/chat";
import { stateFromParam, stateName } from "@/lib/client";
export function AskStateName() {
  const state = stateFromParam(useSearchParams()?.get("state"));
  if (!state) return "Ask about candidates, members of Congress, local offices and elections in all 50 states.";
  return `Ask about candidates, members of Congress, local offices and elections in ${stateName(state)}.`;
}

export function AskEntry({ prompts, national }: { prompts: Record<string, string[]>; national: string[] }) {
  const params = useSearchParams();
  const state = stateFromParam(params?.get("state"));
  const question = params?.get("q")?.trim().slice(0, 300) ?? "";
  return <AskChat question={question} prompts={state ? (prompts[state] ?? national) : national} state={state ?? undefined} />;
}
