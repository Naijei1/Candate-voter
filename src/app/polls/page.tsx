import { buildMetadata } from "@/lib/seo";
import Link from "next/link";
import { Crumbs } from "@/components/ui/Guide";
import { stateConfig } from "@/lib/states";
import { allRaces } from "@/lib/tv/people";

export const metadata = buildMetadata("Polls and Analysis", "/polls");

export default function PollsPage() {
  const state = stateConfig();
  const races = allRaces(state);
  return (
    <div className="wrap [@media(max-width:760px)]:[padding-inline:16px] [margin:0_auto] [max-width:calc(var(--content)_+_2_*_var(--gutter))] [padding-inline:var(--gutter)] [&.page-top]:[padding-top:var(--page-top)] [&.page-top_>_h1:first-child]:mt-0 [&.page-top_>_.crumbs_+_h1]:mt-0 polls-pg [&_.sec:first-of-type]:mt-[32px]">
      <Crumbs items={[{ href: "/", label: "Home" }, { label: "Polls and Analysis" }]} />
      <h1 className="t-h1 [&.pt]:mt-[8px] [@media(max-width:760px)]:text-[36px] [@media(max-width:760px)]:[body:has(.chead)_&.pt]:text-[28px] [@media(max-width:760px)]:[body:has(.chead)_&.pt]:pt-[12px] [text-wrap:balance] text-(--text) [font:700_var(--fs-5)/1.15_var(--serif)] tracking-[-.02em] pt [p&]:text-[16px] [p&]:leading-[1.45] [&:has(~_.pmore[open])]:hidden font-semibold [&.rep]:text-(--text) [&.dem]:text-(--text) [&.ind]:text-(--text) [&.oth]:text-(--text) [&.wi]:text-(--text) [&.lib]:text-(--text) [&.kp]:text-(--text)">Polls and Analysis</h1>
      <p className="lede text-[18px] text-(--text-muted) mt-[12px] max-w-[62ch] [@media(max-width:760px)]:text-[18px] [@media(max-width:760px)]:[body:has(.chead)_&]:text-[16px] [@media(max-width:760px)]:[body:has(.chead)_&]:[margin-block:4px_8px] [@media(min-width:761px)]:text-[18px] [&.sm]:text-[16px] [&.sm]:mt-0 [&.sm]:mb-[16px]">No qualifying polls for {state.name}’s {state.cycle} races.</p>
      <p className="muted text-(--ink-2)">We list a poll only when its method is published. None has met that bar yet.</p>
      <section className="sec [@media(max-width:760px)]:mt-[48px] [margin-top:var(--sec-gap)] [&_.sec-head_+_.sec]:mt-[32px] [&_.sec_+_.sec]:mt-[56px] [@media(max-width:760px)]:[&_.sec-head_+_.sec]:mt-[24px] [@media(max-width:760px)]:[&_.sec_+_.sec]:mt-[40px] [@media(max-width:760px)]:[body:has(.phead)_&]:mt-[24px]" aria-labelledby="h-pr">
        <h2 id="h-pr" className="sec-t [body:has(.crumbs,_.page-root)_&:not(.sm)]:[border-left:0] [body:has(.crumbs,_.page-root)_&:not(.sm)]:pl-0 [body:has(.crumbs,_.page-root)_&]:[border-left-color:var(--red-600)] [body:has(.crumbs,_.page-root)_&]:[border-left:0] [body:has(.crumbs,_.page-root)_&]:pl-0 [font:700_var(--fs-3)/1.2_var(--serif)] tracking-[-.01em]">Race pages</h2>
        <ul className="ruled-l [&_li]:max-w-[none] [&_li]:[border-bottom:1px_solid_var(--border)] [&_li]:[padding:10px_0] [&_li]:min-h-[44px] [&_li]:flex [&_li]:items-center [border-top:1px_solid_var(--border)] mt-[12px]">
          {races.map((race) => (
            <li key={race.raceId}><Link href={`/races/${race.raceId}`}>{race.title}</Link></li>
          ))}
        </ul>
      </section>
    </div>
  );
}
