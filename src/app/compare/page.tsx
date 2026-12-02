import type { Metadata } from "next";
import Link from "next/link";
import { Crumbs } from "@/components/tv/bits";
import { HomeCompare } from "@/components/tv/home/HomeCompare";
import { Icon } from "@/components/tv/Icon";
import { eyebrow, section } from "@/lib/tv/nav";

export const metadata: Metadata = { alternates: { canonical: "/compare" }, title: "Compare" };

export default function ComparePage() {
  return (
    <div className="page-root hub">
      <div className="wrap">
        <Crumbs items={[{ href: "/", label: "Home" }, { label: "Compare" }]} />
        <div className="hub-h">
          <p className="eyebrow">{eyebrow("compare")}</p>
          <h1 className="t-h1 pt">Compare</h1>
          <p className="lede">Pick a race and any two candidates. Each issue shows what both said, with the source for every line.</p>
        </div>
      </div>
      <HomeCompare lead={false} />
      <div className="wrap">
        <p className="hub-more">
          <Link className="btn ghost sm" href={section("races").href}>
            Races to Watch
            <Icon name="arrow" size="sm" />
          </Link>
          <Link className="btn ghost sm" href={section("ask").href}>
            Ask the AI Tool how they differ
            <Icon name="arrow" size="sm" />
          </Link>
        </p>
      </div>
    </div>
  );
}
