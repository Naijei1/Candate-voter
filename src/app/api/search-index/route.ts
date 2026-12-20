import { siteIndex } from "@/lib/view";

export const dynamic = "force-static";
export function GET() {
  return Response.json(siteIndex(), { headers: { "Cache-Control": "public, max-age=3600" } });
}
