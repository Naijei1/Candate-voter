import { buildMetadata } from "@/lib/seo";
import { HomeAffects } from "@/components/tv/home/HomeAffects";

export const metadata = buildMetadata("Affects Me", "/affects-me");

export default function AffectsMePage() {
  return (
    <div className="page-root"><HomeAffects headingLevel={1} /></div>
  );
}
