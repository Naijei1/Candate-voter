import { stateConfig } from "@/lib/states";
import { section } from "@/lib/tv/nav";
import { AskChat } from "@/components/chat/AskChat";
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
    <section className="hs hs-ask [background:var(--band)] relative py-[96px]" id="ask" aria-labelledby="h-ask">
      <div className="wrap [margin:0_auto] [max-width:calc(var(--content)_+_2_*_var(--gutter))] [padding-inline:var(--gutter)]">
        <SectionLead id="h-ask" title="Ask about any candidate" more={{ href: section("ask").href, label: "Open the AI Tool" }}>
          Learn who they are, how they differ, and where they find middle ground.
        </SectionLead>
        <AskChat compact prompts={SAMPLE_QUESTIONS} cycle={state.cycle} state={state.code} />
        <dl className="ab-list grid grid-cols-[repeat(3,_minmax(0,_1fr))] [gap:0_32px] mt-[40px] [border-top:1px_solid_var(--border)]">
          {CARDS.map((card) => (
            <div key={card.title}><dt>{card.title}</dt><dd>{card.text}</dd></div>
          ))}
        </dl>
      </div>
    </section>
  );
}
