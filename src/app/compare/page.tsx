import type { Metadata } from "next";
import { HomeCompare } from "@/components/tv/home/HomeCompare";

export const metadata: Metadata = { alternates: { canonical: "/compare" }, title: "Compare" };

export default function ComparePage() {
  return (
    <div className="page-root">
      <div className="wrap">
        <h1 className="t-h1 pt">Compare</h1>
        <p className="lede">Pick a race and any two candidates. Each issue shows what both said, with the source for every line.</p>
      </div>
      <HomeCompare lead={false} />
    </div>
  );
}
