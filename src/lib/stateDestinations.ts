export type StateDestination = "state" | "races" | "senate" | "delegation" | "local" | "news";

export const DESTINATIONS: Record<StateDestination, { tab: string; action: string; eligible?: string; none?: string }> = {
  state: { tab: "State pages", action: "open the state page" },
  races: { tab: "All races", action: "view races" },
  senate: { tab: "U.S. Senate", action: "view the Senate race", eligible: "U.S. Senate race in 2026", none: "No U.S. Senate race in 2026" },
  delegation: { tab: "Congress", action: "view members of Congress" },
  local: { tab: "Local offices", action: "view local offices" },
  news: { tab: "News", action: "view news sites" },
};

export function stateHref(to: StateDestination, code: string) {
  const path = `/states/${code.toLowerCase()}`;
  if (to === "senate") return `/races/2026-senate-${code}`;
  if (to === "state") return path;
  if (to === "local" && code === "KY") return `${path}?view=local#local`;
  return `${path}#${to}`;
}

export function actionLabel(action: string) {
  return action.charAt(0).toUpperCase() + action.slice(1);
}
