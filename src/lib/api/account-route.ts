import { defineRoute, liveRoute } from "./define-route";
import { json, unauthorized } from "./http";
import { meUser } from "./me-auth";
import { versioned } from "./v1-types";

type Action = (sub: string, body: Record<string, unknown> | null) => Promise<object>;

export function accountRoute(operation: string, action: Action, requiresBody = false, authorize = meUser) {
  return liveRoute(defineRoute({
    auth: "user",
    authorize,
    operation,
    body: requiresBody,
    parse: () => ({ ok: true, query: null }),
    async run({ user, body }) {
      if (!user) return unauthorized();
      if (requiresBody && !body) return json({ error: "bad_request" }, 400);
      const result = await action(user.sub, body);
      return result instanceof Response ? result : versioned(result);
    },
  }));
}
