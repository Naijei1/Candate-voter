import Link from "next/link";
import { US_HERO } from "@/lib/geo/us-hero";
import { enabledStates, stateConfig } from "@/lib/states";
import { heroLine } from "@/lib/tv/election";
import { RESULTS_VISIBLE } from "@/lib/tv/results-gate";
import { HeroPause, HeroSavedLine } from "./client/HeroBits";
import { Icon } from "./Icon";

/** Home hero: the country drawn in thin lines with the available state lit, then one-tap county picks. CSS only; still when motion is reduced. */
export function Hero() {
  const covered = enabledStates();
  const state = stateConfig();
  return (
    <section className="hero hero-b" id="hero" aria-labelledby="h-hero">
      <HeroPause targetId="hero" />
      <div className="hbg hbg-us" aria-hidden="true">
        <div className="usmap">
          <div className="glow" />
          <svg viewBox={US_HERO.viewBox} preserveAspectRatio="xMidYMid meet" focusable="false">
            <path className="mesh" d={US_HERO.mesh} />
            <path className="inset" d={US_HERO.inset} />
            {US_HERO.traces.map((d, index) => (
              <path key={index} className="tr" style={{ ["--i" as string]: index }} pathLength={100} d={d} />
            ))}
            <path className="ky" d={US_HERO.focus.d} />
          </svg>
          <span className="live">
            <i />
            {covered.map((row) => row.name).join(" and ")} races available
          </span>
        </div>
      </div>
      <div className="wrap hero-g">
        <div className="hero-c">
          <h1 id="h-hero" className="t-display">
            <span>Your U.S. Senate</span> <span>and House races</span>
          </h1>
          <p className="hero-s" id="hero-s">
            {heroLine(state, RESULTS_VISIBLE)}
          </p>
          <ul className="hero-pick" role="list" aria-labelledby="hero-s">
            {state.quickCounties.map((county) => (
              <li key={county}>
                <Link className="chip" href={`/ballot?county=${encodeURIComponent(county)}`}>
                  {county}
                </Link>
              </li>
            ))}
            <li>
              <Link className="chip more" href="/ballot">
                Another county
                <Icon name="right" size="sm" />
              </Link>
            </li>
          </ul>
          <HeroSavedLine />
        </div>
      </div>
    </section>
  );
}
