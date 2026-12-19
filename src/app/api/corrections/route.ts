import { createDynamoRepository, createCorrectionLimits } from "@/lib/store";
import { postCorrection } from "@/lib/api";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const limits = createCorrectionLimits();

export function POST(request: Request): Promise<Response> { return postCorrection(request, { ...limits, save: (correction) => createDynamoRepository().saveCorrection(correction), }); }
