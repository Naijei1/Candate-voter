import { pageMeta } from "@/lib/core/meta";
import { HomeAffects } from "@/components/tv/home/HomeAffects";

export const metadata = pageMeta({ title: "Affects Me", path: "/affects-me" });

export default function AffectsMePage() {
  return (
    <div className="page-root"><HomeAffects headingLevel={1} /></div>
  );
}
