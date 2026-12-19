import { liveResource } from "@/lib/api/define-route";
import { getRace } from "@/lib/api/handlers";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const GET = liveResource("raceId", getRace);
