import { PageShell } from "@/components/page/PageShell";
import { pageMeta } from "@/lib/core/meta";
import { WatchCardView } from "@/components/tv/home/HomeRaces";
import { StatePick } from "@/components/tv/StatePick";
import { ElectionNote } from "@/components/tv/Status";
import { stateConfig } from "@/lib/states";
import { racesToWatch } from "@/lib/tv/home";

export const metadata = pageMeta({ title: "Races to Watch", path: "/races" });

export default function RacesPage() {
  const state = stateConfig();
  const cards = racesToWatch(state);
  return (
    <PageShell
      title="Races to Watch"
      lede={<>Every {state.name} U.S. Senate and House race with two or more candidates. Open seats first, then the races with the most money.</>}
    >
      <ElectionNote />
      <ul className="rws [border-top:1px_solid_var(--border)] mt-[8px]" role="list">{cards.map((card) => ( <WatchCardView key={card.raceId} card={card} /> ))}</ul>
      <section className="sec [margin-top:var(--sec-gap)]" aria-labelledby="h-other">
        <div className="sec-head flex [align-items:flex-end] justify-between gap-[16px] mb-[24px]">
          <div>
            <h2 id="h-other" className="sec-t [font:700_var(--fs-3)/1.2_var(--serif)] tracking-[-.01em]">Federal races in every state</h2>
            <p className="sec-sub text-(--text-muted) text-(--ink-2) mt-[6px] max-w-[64ch]">FEC filings for each state’s U.S. Senate and House races, and who holds each seat now.</p>
          </div>
        </div>
        <StatePick to="races" label="State" />
      </section>
    </PageShell>
  );
}
