import { RESULTS_VISIBLE } from "@/lib/tv/results-gate";
import { stateConfig } from "@/lib/states";
import { HeroFilm } from "../client/home/HeroFilm";
import { Icon } from "../Icon";
import { electionStatus } from "@/lib/tv/election";
import { ElectionStatus } from "../Status";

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
            Explore U.S. Senate and House races and campaign finance in all 50 states.
            <b>Kentucky’s full ballot guide includes {RESULTS_VISIBLE && `${state.cycle} winners, `}officeholders and districts.</b>
          </p>
          {over ? null : (
            <p className="hh-live">
              <span className="dot" aria-hidden="true" />
              Live now: {state.name}’s U.S. Senate and House races.
            </p>
          )}
          <div className="hh-a">
            <a href="#start-here" className="btn red lg">
              Find my races <Icon name="arrow" size="sm" />
            </a>
          </div>
        </div>
      </section>
      <section className="hstat" aria-label="Election status">
        <div className="wrap">
          <ElectionStatus where />
        </div>
      </section>
    </>
  );
}
