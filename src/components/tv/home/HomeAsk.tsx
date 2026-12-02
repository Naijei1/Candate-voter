import Link from "next/link";
import { stateConfig } from "@/lib/states";
import { eyebrow, section } from "@/lib/tv/nav";
import { AskBox } from "../client/home/AskBox";
import { Icon } from "../Icon";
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
        <SectionLead id="h-ask" eyebrow={`${eyebrow("ask")} · Ask THE VOTE`} title="Ask anything about any candidate." center>
          Learn who they are, how they differ, and where they find middle ground.
        </SectionLead>
        <AskBox prompts={SAMPLE_QUESTIONS} cycle={state.cycle} state={state.code} />
        <div className="ab-cards">
          {CARDS.map((card) => (
            <div className="ab-card" key={card.title}>
              <h3>{card.title}</h3>
              <p>{card.text}</p>
            </div>
          ))}
          <Link className="btn ghost ab-open" href={section("ask").href}>
            Open the AI Tool
            <Icon name="arrow" size="sm" />
          </Link>
        </div>
      </div>
    </section>
  );
}
