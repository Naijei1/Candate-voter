import { liveRoute, getZipLookup } from "@/lib/api";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const GET = liveRoute(getZipLookup);
