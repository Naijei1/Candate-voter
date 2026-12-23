import type { Action, DetailKey, DetailTag, Household, Level } from "./types";
import { DETAIL_KEYS } from "./types";

function tagsOf(household: Household): DetailTag[] {
  return DETAIL_KEYS.flatMap((key) => {
    const value = household[key];
    return value ? [`${key}:${value}` as DetailTag] : [];
  });
}

function bucket(action: Action, chosen: Set<DetailTag>): number {
  if (action.tags.some((tag) => chosen.has(tag))) return 0;
  if (action.noted && action.reach === "general") return 1;
  if (action.noted) return 2;
  return 3;
}

export function rankActions(actions: Action[], household: Household): Action[] {
  const chosen = new Set(tagsOf(household));
  return actions
    .map((action, index) => ({ action, index }))
    .sort((a, b) => {
      const rank = bucket(a.action, chosen) - bucket(b.action, chosen);
      if (rank) return rank;
      const date = b.action.stageDate.localeCompare(a.action.stageDate);
      if (date) return date;
      const bill = a.action.bill.localeCompare(b.action.bill, "en");
      if (bill) return bill;
      return a.index - b.index;
    })
    .map((row) => row.action);
}

export function filterLevel(actions: Action[], level: "all" | Level): Action[] {
  if (level === "all") return actions;
  return actions.filter((action) => action.level === level);
}

export function usedDetails(actions: Action[]): Set<DetailKey> {
  const used = new Set<DetailKey>();
  for (const action of actions) {
    for (const tag of action.tags) used.add(tag.split(":")[0] as DetailKey);
  }
  return used;
}

export function matchReason(action: Action, household: Household): { effect: string; chose: string } | null {
  for (const key of DETAIL_KEYS) {
    const value = household[key];
    if (!value) continue;
    const tag = `${key}:${value}` as DetailTag;
    const effect = action.effects.find((row) => row.tag === tag);
    if (effect) return { effect: effect.text, chose: value };
  }
  return null;
}
