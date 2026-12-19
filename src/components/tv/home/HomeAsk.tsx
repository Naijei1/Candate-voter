import { stateConfig } from "@/lib/states";
import { section } from "@/lib/tv/nav";
import { AskBox } from "../client/home/AskBox";
import { SectionLead } from "./SectionLead";

export const SAMPLE_QUESTIONS = [
  "How much has each Senate candidate raised?",
  "Who won the 6th District?",
  "Where does Zach Dembo stand on health care costs?",
  "Who ran in the 4th District?",
  "Who gives to Andy Barr’s campaign?",
  "What did Comer and Williams say about data centers?",
];

const CARDS = [
  { title: "Learn the candidates", text: "From their own websites, statements and FEC filings." },
  { title: "See the differences", text: "Side by side, issue by issue, with every source." },
  { title: "Find the middle ground", text: "Where two candidates say the same thing." },
];

export function HomeAsk() {
  const state = stateConfig();
  return (
    <section className="hs [@media(max-width:760px)]:[padding:var(--sec-gap)_0] [&_+_.hs]:[border-top:0] [&:nth-of-type(odd)]:[background:none] hs-ask [background:var(--band)] [&_.chip.ab-c]:[background:var(--surface-raised)] relative py-[96px]" id="ask" aria-labelledby="h-ask">
      <div className="wrap [@media(max-width:760px)]:[padding-inline:16px] [margin:0_auto] [max-width:calc(var(--content)_+_2_*_var(--gutter))] [padding-inline:var(--gutter)] [&.page-top]:[padding-top:var(--page-top)] [&.page-top_>_h1:first-child]:mt-0 [&.page-top_>_.crumbs_+_h1]:mt-0">
        <SectionLead id="h-ask" title="Ask about any candidate" more={{ href: section("ask").href, label: "Open the AI Tool" }}>
          Learn who they are, how they differ, and where they find middle ground.
        </SectionLead>
        <AskBox prompts={SAMPLE_QUESTIONS} cycle={state.cycle} state={state.code} />
        <dl className="ab-list [&_>_div]:pt-[16px] [&_dt]:[font:700_18px/1.3_var(--sans)] [&_dt]:text-(--text) [&_dd]:[margin:6px_0_0] [&_dd]:text-(--text-muted) [&_dd]:text-[16px] [&_dd]:max-w-[none] [@media(max-width:760px)]:grid-cols-[1fr] [@media(max-width:760px)]:[&_>_div]:[padding:14px_0] [@media(max-width:760px)]:[&_>_div]:[border-bottom:1px_solid_var(--border)] grid grid-cols-[repeat(3,_minmax(0,_1fr))] [gap:0_32px] mt-[40px] [border-top:1px_solid_var(--border)]">
          {CARDS.map((card) => (
            <div key={card.title}><dt>{card.title}</dt><dd>{card.text}</dd></div>
          ))}
        </dl>
      </div>
    </section>
  );
}
