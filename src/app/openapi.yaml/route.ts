import { basePathFromEnv } from "@/lib/base-path";
import { openApiDocument, originFromRequest } from "@/lib/api/http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export function GET(request: Request): Response { const serverUrl = `${originFromRequest(request)}${basePathFromEnv()}`; return new Response(openApiDocument(serverUrl), { headers: { "Content-Type": "application/yaml; charset=utf-8", "Cache-Control": "public, max-age=300", }, }); }
