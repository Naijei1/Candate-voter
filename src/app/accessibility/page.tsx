import { PageShell } from "@/components/page/PageShell"; import { pageMeta } from "@/lib/core/index";
export const metadata = pageMeta({ title: "Accessibility", path: "/accessibility" });
export default function AccessibilityPage() { return (<PageShell nested className="prose" crumbs={[{ href: "/", label: "Home" }, { label: "Accessibility" }]} title="Accessibility" > <ul className="flex flex-col gap-2 mb-6"> <li>Pick your county from a list to find your races without the map.</li>
        <li>The home film respects reduced-motion and data-saver settings. It pauses offscreen and when the tab is hidden.</li> <li>Keyboard focus has a visible outline. Every control is at least 44 pixels.</li> <li>Party names and funding amounts appear in text.</li>
        <li>The site uses a dark background with light text.</li></ul></PageShell>); }
