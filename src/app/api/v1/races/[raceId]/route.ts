import { liveResource, getRace } from "@/lib/api";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const GET = liveResource("raceId", getRace);
