import { stateConfig } from "@/lib/states";
import { zipRaceIndex } from "@/lib/tv/home";
import { HeroFilm } from "../client/home/HeroFilm";
import { LocateButton } from "../client/home/Locate";
import { YoursLink } from "../client/Yours";
import { Icon } from "../Icon";
import { electionStatus } from "@/lib/tv/election";
import { ElectionStatus } from "../Status";

/** Section 1: THE VOTE over the film, the mission and the two ways in. */
export function HomeHero() {
  const state = stateConfig();
  const over = electionStatus(state).over;
  return (
    <>
      <section className="hh" id="hero" aria-labelledby="h-hero">
        <HeroFilm targetId="hero" />
        <div className="hh-c">
          <p className="hh-stars" aria-hidden="true">
            ★ <span>★</span> ★
          </p>
          <h1 id="h-hero" className="hh-t" translate="no">
            THE VOTE
          </h1>
          <span className="hh-rule" aria-hidden="true" />
          <p className="hh-s">
            Every race. Every candidate. Every dollar.
            <b>From your school board to the White House.</b>
          </p>
          {over ? null : (
            <p className="hh-live">
              <span className="dot" aria-hidden="true" />
              Live now: {state.name}’s U.S. Senate and House races.
            </p>
          )}
          <div className="hh-a">
            <LocateButton cycle={state.cycle} state={state.code} races={zipRaceIndex(state)} className="btn red lg" />
            <YoursLink className="btn ghost lg">
              See My Races
              <Icon name="arrow" size="sm" />
            </YoursLink>
          </div>
        </div>
        <a className="hh-scroll" href="#map">
          Scroll
          <Icon name="down" size="sm" />
        </a>
      </section>
      <section className="hstat" aria-label="Election status">
        <div className="wrap">
          <ElectionStatus where />
        </div>
      </section>
    </>
  );
}
