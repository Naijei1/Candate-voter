import { accountRoute } from "@/lib/api/account-route";
import { json } from "@/lib/api/http";
import type { Preferences } from "@/lib/api/v1-types";
import { kyPlace, validIssues } from "@/lib/users/preferences";
import { getPreferences, savePreferences } from "@/lib/users/store";

export const dynamic = "force-dynamic";

export const GET = accountRoute("getPreferences", async sub => ({ preferences: await getPreferences(sub) }));

export const PUT = accountRoute("savePreferences", async (sub, body) => {
  if (!body) return json({ error: "bad_request" }, 400);
  const values: Partial<Preferences> = {};
  if ("geography" in body) {
    values.geography = kyPlace(body.geography);
    if (!values.geography && body.geography !== null) return json({ error: "bad_request" }, 400);
  }
  if ("issues" in body) {
    if (!Array.isArray(body.issues) || body.issues.length > 100) return json({ error: "bad_request" }, 400);
    values.issues = validIssues(body.issues);
  }
  if (!Object.keys(values).length) return json({ error: "bad_request" }, 400);
  return { preferences: await savePreferences(sub, values, body.seedIssues === true) };
}, true);
