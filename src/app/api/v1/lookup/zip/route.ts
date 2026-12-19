import { liveRoute } from "@/lib/api/define-route";
import { getZipLookup } from "@/lib/api/handlers";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const GET = liveRoute(getZipLookup);
