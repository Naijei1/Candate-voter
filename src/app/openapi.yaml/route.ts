import { readFileSync } from "node:fs"; import { join } from "node:path"; import { basePathFromEnv } from "@/lib/model"; import { originFromRequest } from "@/lib/api";
export const dynamic = "force-dynamic";
export function GET(request: Request): Response { const body = readFileSync(join(process.cwd(), "data", "openapi.yaml"), "utf8").replace("__SERVER_URL__", () => originFromRequest(request) + basePathFromEnv());
  return new Response(body, { headers: { "Content-Type": "application/yaml; charset=utf-8", "Cache-Control": "public, max-age=300" } }); }
