import type { Metadata } from "next";
import Link from "next/link";
import { section } from "@/lib/tv/nav";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <div className="wrap page-root page-top">
      <h1 className="t-h1 pt">Page not found</h1>
      <p className="lede">We can’t find that page. It may have moved.</p>
      <ul className="plain-list admin-l">
        <li>
          <Link href={section("map").href}>Election Map</Link>
        </li>
        <li>
          <Link href={section("races").href}>Races to Watch</Link>
        </li>
        <li>
          <Link href="/search">Search</Link>
        </li>
        <li>
          <Link href="/">Home</Link>
        </li>
      </ul>
    </div>
  );
}
