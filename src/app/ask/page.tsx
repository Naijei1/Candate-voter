import type { Metadata } from "next";
import Link from "next/link";
import { AnswerView } from "@/components/tv/Ask";
import { Crumbs } from "@/components/tv/bits";
import { AskBox } from "@/components/tv/client/home/AskBox";
import { SAMPLE_QUESTIONS } from "@/components/tv/home/HomeAsk";
import { Icon } from "@/components/tv/Icon";
import { withBasePath } from "@/lib/base-path";
import { federalAskQuestions } from "@/lib/chat/state-copy";
import { DEFAULT_STATE, hasFullGuide, stateConfig, stateFromParam } from "@/lib/states";
import { answerQuestion } from "@/lib/tv/ask";
import { eyebrow, section } from "@/lib/tv/nav";

export const metadata: Metadata = { alternates: { canonical: "/ask" }, title: "AI Tool" };

type PageProps = { searchParams: Promise<{ q?: string | string[]; state?: string | string[] }> };

const SUGGESTIONS = ["How much has each Senate candidate raised?", "Who is on my ballot in Fayette County?"];

const CARDS = [
  { title: "Learn the candidates", text: "From their own websites, statements and FEC filings.", href: section("races").href, link: "Races to Watch" },
  { title: "See the differences", text: "Side by side, issue by issue, with every source.", href: section("compare").href, link: "Compare two candidates" },
  { title: "Follow the money", text: "Raised, spent and cash on hand from FEC reports.", href: section("money").href, link: "Finances" },
];

export default async function AskPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const raw = params.q;
  const question = (Array.isArray(raw) ? raw[0] : raw)?.trim().slice(0, 300) ?? "";
  const state = stateConfig(stateFromParam(params.state) ?? DEFAULT_STATE);
  const records = (
    <section className="hub-rec" aria-labelledby="h-rec">
      <h2 id="h-rec" className="sec-t sm">
        Answer from our records
      </h2>
      <p className="sec-sub">No AI model: a direct look-up in our filings, statements and FEC reports.</p>
      <form className="composer big ask-box" action={withBasePath("/ask")} method="get" role="search" aria-label="Answer from our records">
        <label className="sr" htmlFor="askq">
          Your question
        </label>
        <input id="askq" name="q" placeholder="Ask about a race or candidate…" autoComplete="off" enterKeyHint="send" defaultValue={question} maxLength={300} />
        <button className="btn primary" type="submit">
          Ask
        </button>
      </form>
      <div className="chips" id="ask-sugg">
        {SUGGESTIONS.map((text) => (
          <Link key={text} className="chip" href={`/ask?q=${encodeURIComponent(text)}`}>
            {text}
          </Link>
        ))}
      </div>
      <div id="ask-out" aria-live="polite">
        {question ? <AnswerView question={question} answer={answerQuestion(question)} /> : null}
      </div>
    </section>
  );
  return (
    <div className="wrap page-root hub">
      <Crumbs items={[{ href: "/", label: "Home" }, { label: "AI Tool" }]} />
      <div className="hub-h">
        <p className="eyebrow">{eyebrow("ask")}</p>
        <h1 className="t-h1 pt ask-h">AI Tool</h1>
        <p className="lede ask-l">Ask about candidates, members of Congress, local offices and elections in {state.name} or any other state.</p>
      </div>
      {question ? records : null}
      <AskBox prompts={hasFullGuide(state) ? SAMPLE_QUESTIONS : federalAskQuestions(state)} cycle={state.cycle} state={state.code} />

      <ul className="hub-cards" role="list">
        {CARDS.map((card) => (
          <li key={card.title} className="ab-card">
            <h2>{card.title}</h2>
            <p>{card.text}</p>
            <Link href={card.href}>
              {card.link}
              <Icon name="right" size="sm" />
            </Link>
          </li>
        ))}
      </ul>

      {question ? null : records}
    </div>
  );
}
