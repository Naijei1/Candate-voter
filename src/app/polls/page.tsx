import { TextLink } from "@/components/ui/TextLink";
import { Section } from "@/components/page/Section";
import { pageMeta } from "@/lib/core/meta";
import { Crumbs } from "@/components/ui/Guide";
import { stateConfig } from "@/lib/states";
import { allRaces } from "@/lib/tv/people";

export const metadata = pageMeta({ title: "Polls and Analysis", path: "/polls" });

export default function PollsPage() {
  const state = stateConfig();
  const races = allRaces(state);
  return (
    <div className="wrap [margin:0_auto] [max-width:calc(var(--content)_+_2_*_var(--gutter))] [padding-inline:var(--gutter)] polls-pg">
      <Crumbs items={[{ href: "/", label: "Home" }, { label: "Polls and Analysis" }]} />
      <h1 className="t-h1 [text-wrap:balance] text-(--text) [font:700_var(--fs-5)/1.15_var(--serif)] tracking-[-.02em] pt font-semibold">Polls and Analysis</h1>
      <p className="lede text-[18px] text-(--text-muted) mt-[12px] max-w-[62ch]">No qualifying polls for {state.name}’s {state.cycle} races.</p>
      <p className="muted text-(--ink-2)">We list a poll only when its method is published. None has met that bar yet.</p>
      <Section headingId="h-pr" title="Race pages">
        <ul className="ruled-l [border-top:1px_solid_var(--border)] mt-[12px]">
          {races.map((race) => (
            <li key={race.raceId}><TextLink href={`/races/${race.raceId}`}>{race.title}</TextLink></li>
          ))}
        </ul>
      </Section>
    </div>
  );
}
