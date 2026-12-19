"use client";

import { useSearchParams } from "next/navigation";
import { AskChat } from "@/components/chat";
import { DEFAULT_STATE, stateFromParam, stateName } from "@/lib/client";

export function AskStateName() {
  return stateName(stateFromParam(useSearchParams()?.get("state")) ?? DEFAULT_STATE);
}

export function AskEntry({ prompts }: { prompts: Record<string, string[]> }) {
  const params = useSearchParams();
  const state = stateFromParam(params?.get("state"));
  const question = params?.get("q")?.trim().slice(0, 300) ?? "";
  return <AskChat question={question} prompts={prompts[state ?? DEFAULT_STATE] ?? prompts[DEFAULT_STATE] ?? []} state={state ?? undefined} />;
}
