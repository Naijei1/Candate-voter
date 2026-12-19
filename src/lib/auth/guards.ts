import { currentUser } from "./session";
import { enabledStates, statePath } from "../states";

export function isAdmin(user: { groups?: readonly string[] } | null): boolean {
  return user?.groups?.includes("admin") ?? false;
}

export async function adminActor(): Promise<{ email: string; sub: string } | null> {
  const user = await currentUser();
  if (!user || !isAdmin(user)) return null;
  return user;
}

const STATE_PATHS = new Set(enabledStates().map(statePath));

export function followReturnPath(value: unknown): string | null {
  return typeof value === "string" && (STATE_PATHS.has(value) || /^\/(?:races|candidates)\/[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(value))
    ? value
    : null;
}
