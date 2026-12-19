import { defineRoute, liveRoute } from "./define-route";
import { unauthorized } from "./http";
import { meUser } from "./me-auth";
import { versioned } from "./v1-types";

type Action = (sub: string, body: Record<string, unknown> | null) => Promise<object>;

export function accountRoute(operation: string, action: Action, body = false) {
  return liveRoute(defineRoute({
    auth: "user",
    authorize: meUser,
    operation,
    body,
    parse: () => ({ ok: true, query: null }),
    async run({ user, body }) {
      if (!user) return unauthorized();
      const result = await action(user.sub, body);
      return result instanceof Response ? result : versioned(result);
    },
  }));
}
