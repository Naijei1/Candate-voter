import type { Metadata } from "next";
import { HomeAffects } from "@/components/tv/home/HomeAffects";

export const metadata: Metadata = { alternates: { canonical: "/affects-me" }, title: "Affects Me" };

export default function AffectsMePage() {
  return (
    <div className="page-root">
      <HomeAffects headingLevel={1} />
    </div>
  );
}
