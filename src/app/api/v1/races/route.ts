import { liveRoute } from "@/lib/api/define-route";
import { getRaces } from "@/lib/api/handlers";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const GET = liveRoute(getRaces);
