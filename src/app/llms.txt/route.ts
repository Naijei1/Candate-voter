import { readFileSync } from "node:fs"; import { join } from "node:path"; import { basePathFromEnv } from "@/lib/model"; import { originFromRequest } from "@/lib/api";
export const dynamic = "force-dynamic";
export function GET(request: Request): Response { const body = readFileSync(join(process.cwd(), "data", "llms.txt"), "utf8").replaceAll("__ROOT__", () => originFromRequest(request) + basePathFromEnv());
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=300" } }); }
