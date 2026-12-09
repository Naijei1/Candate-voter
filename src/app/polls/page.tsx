import type { Metadata } from "next";
import Link from "next/link";
import { Crumbs } from "@/components/tv/bits";
import { stateConfig } from "@/lib/states";
import { allRaces } from "@/lib/tv/people";

export const metadata: Metadata = { alternates: { canonical: "/polls" }, title: "Polls and Analysis" };

export default function PollsPage() {
  const state = stateConfig();
  const races = allRaces(state);
  return (
    <div className="wrap polls-pg">
      <Crumbs items={[{ href: "/", label: "Home" }, { label: "Polls and Analysis" }]} />
      <h1 className="t-h1 pt">Polls and Analysis</h1>
      <p className="lede">
        No qualifying polls for {state.name}’s {state.cycle} races.
      </p>
      <p className="muted">We list a poll only when its method is published. None has met that bar yet.</p>
      <section className="sec" aria-labelledby="h-pr">
        <h2 id="h-pr" className="sec-t">
          Race pages
        </h2>
        <ul className="ruled-l">
          {races.map((race) => (
            <li key={race.raceId}>
              <Link href={`/races/${race.raceId}`}>{race.title}</Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
