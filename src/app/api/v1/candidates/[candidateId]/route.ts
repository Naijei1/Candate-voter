import { liveResource, getCandidate } from "@/lib/api";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const GET = liveResource("candidateId", getCandidate);
