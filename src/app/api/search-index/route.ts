import { fullIndex } from "@/lib/search/siteIndex";

export const dynamic = "force-static";
export const revalidate = 3600;
export function GET() {
  return Response.json(fullIndex(), { headers: { "Cache-Control": "public, max-age=3600" } });
}
