import { basePathFromEnv } from "@/lib/base-path";
import { llmsText, originFromRequest } from "@/lib/api/http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export function GET(request: Request): Response { const body = llmsText({ origin: originFromRequest(request), basePath: basePathFromEnv(), }); return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=300", }, }); }
