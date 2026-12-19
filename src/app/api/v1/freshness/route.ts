import { liveRoute } from "@/lib/api/http";
import { getFreshness } from "@/lib/api/handlers";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const GET = liveRoute(getFreshness);
