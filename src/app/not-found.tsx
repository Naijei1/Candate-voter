import { TextLink } from "@/components/ui"; import { PageShell } from "@/components/layout"; import type { Metadata } from "next"; import { Button } from "@/components/ui";
import { section } from "@/lib/model";
export const metadata: Metadata = { title: "Page not found" };
export default function NotFound() { return (<PageShell title="Page not found" lede="We can’t find that page. It may have moved." >
      <ul className="plain-list"><li><TextLink href={section("map").href}>Election Map</TextLink></li><li><TextLink href={section("races").href}>Races to Watch</TextLink></li><li><TextLink href="/search">Search</TextLink></li><li><Button variant="primary" href="/">Home</Button></li></ul></PageShell>); }
