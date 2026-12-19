import { logReadError } from "../data/read";
import { liveApiDeps, type ApiDeps } from "./deps";
import { json, rejectUnauthorized, unauthorized } from "./http";
import { readObject } from "./input";

type Identity = { sub: string };
type Access = { auth: "public" | "apiKey" } | {
  auth: "user" | "admin";
  authorize: (request: Request) => Promise<Identity | null>;
};
type Context<Q> = {
  deps: ApiDeps;
  query: Q;
  user: Identity | null;
  body: Record<string, unknown> | null;
};
type Route<Q> = Access & {
  operation: string;
  parse: (url: URL, deps: ApiDeps) => { ok: true; query: Q } | { ok: false; message: string };
  invalid?: (message: string) => Response;
  body?: boolean;
  rateLimit?: (request: Request) => Response | null | Promise<Response | null>;
  cache?: string;
  run: (context: Context<Q>) => Promise<unknown>;
};

export function defineRoute<Q>(route: Route<Q>) {
  return async (request: Request, deps: ApiDeps): Promise<Response> => {
    try {
      let user = null;
      if (route.auth === "apiKey") {
        const denied = rejectUnauthorized(request, deps.env);
        if (denied) return denied;
      } else if ("authorize" in route) {
        user = await route.authorize(request);
        if (!user) return unauthorized();
      }
      const limited = await route.rateLimit?.(request);
      if (limited) return limited;
      const parsed = route.parse(new URL(request.url), deps);
      if (!parsed.ok) {
        return route.invalid?.(parsed.message) ?? json({ error: "bad_request", message: parsed.message }, 400);
      }
      const body = route.body ? await readObject(request) : null;
      const result = await route.run({ deps, query: parsed.query, user, body });
      if (result instanceof Response) return result;
      return json(result, 200, route.cache ? { "Cache-Control": route.cache } : {});
    } catch (error) {
      if (route.auth === "apiKey" || route.auth === "user") logReadError(route.operation, error);
      return json({ error: "unavailable" }, 503);
    }
  };
}

export function liveRoute(handler: (request: Request, deps: ApiDeps) => Promise<Response>) {
  return (request: Request) => handler(request, liveApiDeps());
}

export function liveResource<K extends string>(
  key: K,
  handler: (request: Request, id: string, deps: ApiDeps) => Promise<Response>,
) {
  return async (request: Request, context: { params: Promise<Record<K, string>> }) => {
    const params = await context.params;
    return handler(request, params[key], liveApiDeps());
  };
}
