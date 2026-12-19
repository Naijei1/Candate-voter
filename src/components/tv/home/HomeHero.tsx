import { Button } from "@/components/ui";
import { RESULTS_VISIBLE } from "@/lib/tv/results-gate";
import { stateConfig } from "@/lib/states";
import { HeroFilm } from "../client/home/HeroFilm";
import { Icon } from "@/components/ui/Icon";
import { electionStatus } from "@/lib/tv/election";
import { ElectionStatus } from "../Status";

export function HomeHero() {
  const state = stateConfig();
  const over = electionStatus(state).over;
  return (
    <>
      <section className="hh relative [min-height:min(86vh,_780px)] grid [place-items:center] text-center overflow-hidden [isolation:isolate] [background:#14171A] [@media(max-width:760px)]:min-h-[auto] [@media(max-width:760px)]:pb-0" id="hero" aria-labelledby="h-hero">
        <HeroFilm targetId="hero" />
        <div className="hh-c [@media(max-width:760px)]:[padding:48px_16px_96px] [@media(max-width:360px)]:pt-[28px] [padding:96px_24px_120px] max-w-[980px] [--focus:var(--on-accent)]">
          <p className="hh-stars tracking-[1.6em] text-[14px] [&_span]:text-[18px] [@media(max-width:760px)]:tracking-[1em] [@media(max-width:760px)]:ml-[1em] max-w-[none] [margin:0_auto_8px] pl-[1.6em] text-(--flag-red-t) [@media(max-width:359px)]:pl-[1em]" aria-hidden="true">★ <span>★</span> ★</p>
          <h1 id="h-hero" className="hh-t [font:700_clamp(64px,_12vw,_168px)/.95_var(--serif)] tracking-[.06em] m-[0] text-(--cream) pl-[.06em] [text-shadow:0_4px_28px_rgb(0_0_0_/_55%)]" translate="no">THE VOTE</h1>
          <span className="hh-rule block h-[4px] [margin:22px_auto_22px] rounded-[2px] w-[96px] [background:linear-gradient(90deg,_var(--flag-red)_0_50%,_var(--accent)_50%_100%)]" aria-hidden="true" />
          <p className="hh-s [&_b]:block [&_b]:text-(--cream) [&_b]:font-bold text-(--cream) [text-shadow:0_1px_14px_rgb(0_0_0_/_60%)] max-w-[none] [margin-inline:auto] [&_b]:[text-shadow:0_1px_14px_rgb(0_0_0_/_60%)] [&_b]:max-w-[none] [&_b]:[margin-inline:auto] text-[clamp(18px,_2vw,_22px)] leading-[1.45] text-(--text)">
            Explore U.S. Senate and House races and campaign finance in all 50 states.
            <b>Kentucky’s full ballot guide includes {RESULTS_VISIBLE && `${state.cycle} winners, `}officeholders and districts.</b>
          </p>
          {over ? null : (
            <p className="hh-live inline-flex items-center gap-[8px] mt-[18px] text-[16px] text-(--text) [padding:6px_14px] rounded-[999px] [background:rgb(20_23_26_/_60%)] [border:1px_solid_rgb(var(--fg-rgb)_/_18%)] [margin-inline:auto] max-w-[none] [&_.dot]:[background:var(--flag-red)]">
              <span className="dot" aria-hidden="true" />
              Live now: {state.name}’s U.S. Senate and House races.
            </p>
          )}
          <div className="hh-a [@media(max-width:760px)]:flex-col [@media(max-width:760px)]:items-stretch [@media(max-width:760px)]:w-full [@media(max-width:760px)]:[&_.ui-btn]:w-full [@media(max-width:760px)]:mt-[24px] flex flex-wrap justify-center gap-[16px] mt-[32px]">
            <Button href="#start-here" variant="primary" size="lg">Find my races <Icon name="arrow" size="sm" /></Button>
          </div>
        </div>
      </section>
      <section className="hstat [&_.estat]:[background:transparent] m-0 [&_.estat]:m-0 p-0 [background:#22272C] [border-bottom:1px_solid_rgb(var(--fg-rgb)_/_8%)] [&_.estat]:[border-left:0] [&_.estat]:[padding:14px_0] [&_.estat]:flex [&_.estat]:flex-wrap [&_.estat]:justify-between [&_.estat]:[gap:6px_24px] [&_.estat-l_a]:text-(--text) [&_.estat-l_a]:font-semibold [&_.estat]:[border:0] [&_.estat]:rounded-none" aria-label="Election status"><div className="wrap [@media(max-width:760px)]:[padding-inline:16px] [margin:0_auto] [max-width:calc(var(--content)_+_2_*_var(--gutter))] [padding-inline:var(--gutter)] [&.page-top]:[padding-top:var(--page-top)] [&.page-top_>_h1:first-child]:mt-0 [&.page-top_>_.crumbs_+_h1]:mt-0"><ElectionStatus where /></div></section>
    </>
  );
}
