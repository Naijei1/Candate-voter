import { buildMetadata } from "@/lib/seo";
import { Crumbs } from "@/components/ui/Guide";

export const metadata = buildMetadata("Accessibility", "/accessibility");

export default function AccessibilityPage() {
  return (
    <div className="wrap [@media(max-width:760px)]:[padding-inline:16px] [margin:0_auto] [max-width:calc(var(--content)_+_2_*_var(--gutter))] [padding-inline:var(--gutter)] [&.page-top]:[padding-top:var(--page-top)] [&.page-top_>_h1:first-child]:mt-0 [&.page-top_>_.crumbs_+_h1]:mt-0 prose">
      <Crumbs items={[{ href: "/", label: "Home" }, { label: "Accessibility" }]} />
      <h1 className="t-h1 [&.pt]:mt-[8px] [@media(max-width:760px)]:text-[36px] [@media(max-width:760px)]:[body:has(.chead)_&.pt]:text-[28px] [@media(max-width:760px)]:[body:has(.chead)_&.pt]:pt-[12px] [text-wrap:balance] text-(--text) [font:700_var(--fs-5)/1.15_var(--serif)] tracking-[-.02em] pt [p&]:text-[16px] [p&]:leading-[1.45] [&:has(~_.pmore[open])]:hidden font-semibold [&.rep]:text-(--text) [&.dem]:text-(--text) [&.ind]:text-(--text) [&.oth]:text-(--text) [&.wi]:text-(--text) [&.lib]:text-(--text) [&.kp]:text-(--text)">Accessibility</h1>
      <ul className="checks flex flex-col gap-[10px] mb-[24px] [&_li]:flex [&_li]:gap-[10px] [&_li]:items-start [&_.ic]:text-(--ok) [&_.ic]:mt-[4px]">
        <li>Pick your county from a list to find your races without the map.</li>
        <li>The home film respects reduced-motion and data-saver settings. It pauses offscreen and when the tab is hidden.</li>
        <li>Keyboard focus has a visible outline. Every control is at least 44 pixels.</li>
        <li>Party is shown in words as well as color. Money bars carry labels and patterns.</li>
        <li>Light and dark themes both meet WCAG AA contrast.</li>
      </ul>
    </div>
  );
}
