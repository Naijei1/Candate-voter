import { PageShell } from "@/components/page/PageShell";
import { pageMeta } from "@/lib/core/meta";

export const metadata = pageMeta({ title: "Accessibility", path: "/accessibility" });

export default function AccessibilityPage() {
  return (
    <PageShell nested className="prose"
      crumbs={[{ href: "/", label: "Home" }, { label: "Accessibility" }]}
      title="Accessibility"
    >
      <ul className="checks flex flex-col gap-[10px] mb-[24px] [&_li]:flex [&_li]:gap-[10px] [&_li]:items-start [&_.ic]:text-(--ok) [&_.ic]:mt-[4px]">
        <li>Pick your county from a list to find your races without the map.</li>
        <li>The home film respects reduced-motion and data-saver settings. It pauses offscreen and when the tab is hidden.</li>
        <li>Keyboard focus has a visible outline. Every control is at least 44 pixels.</li>
        <li>Party is shown in words as well as color. Money bars carry labels and patterns.</li>
        <li>Light and dark themes both meet WCAG AA contrast.</li>
      </ul>
    </PageShell>
  );
}
