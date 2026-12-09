import { stateConfig } from "@/lib/states";
import { section } from "@/lib/tv/nav";
import { AskBox } from "../client/home/AskBox";
import { SectionLead } from "./SectionLead";

/** Questions our records can answer today. */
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

/** Section 3: a working chat box, sample questions and the way into the full AI Tool. */
export function HomeAsk() {
  const state = stateConfig();
  return (
    <section className="hs hs-ask" id="ask" aria-labelledby="h-ask">
      <div className="wrap">
        <SectionLead id="h-ask" title="Ask about any candidate" more={{ href: section("ask").href, label: "Open the AI Tool" }}>
          Learn who they are, how they differ, and where they find middle ground.
        </SectionLead>
        <AskBox prompts={SAMPLE_QUESTIONS} cycle={state.cycle} state={state.code} />
        <dl className="ab-list">
          {CARDS.map((card) => (
            <div key={card.title}>
              <dt>{card.title}</dt>
              <dd>{card.text}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
