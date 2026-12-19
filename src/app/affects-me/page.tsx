import { pageMeta } from "@/lib/core/meta";
import { HomeAffects } from "@/components/tv/home/HomeAffects";

export const metadata = pageMeta({ title: "Affects Me", path: "/affects-me" });

export default function AffectsMePage() {
  return (
    <div className="page-root [@media(min-width:761px)]:pt-[32px] [@media(max-width:600px)]:[&_.sec-head]:flex-wrap [@media(max-width:600px)]:[&_.sec-head]:items-start [@media(max-width:760px)]:[&:has(.nf)_>_.lede]:mt-[8px]"><HomeAffects headingLevel={1} /></div>
  );
}
