import { AskChat } from "@/components/chat/AskChat";
import type { Metadata } from "next";
import Link from "next/link";
import { Crumbs } from "@/components/tv/bits";
import { SAMPLE_QUESTIONS } from "@/components/tv/home/HomeAsk";
import { federalAskQuestions } from "@/lib/chat/state-copy";
import { DEFAULT_STATE, hasFullGuide, stateConfig, stateFromParam } from "@/lib/states";

export const metadata: Metadata = { alternates: { canonical: "/ask" }, title: "AI Tool" };

type PageProps = { searchParams: Promise<{ q?: string | string[]; state?: string | string[] }> };

export default async function AskPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const raw = params.q;
  const question = (Array.isArray(raw) ? raw[0] : raw)?.trim().slice(0, 300) ?? "";
  const state = stateConfig(stateFromParam(params.state) ?? DEFAULT_STATE);
  return (
    <div className="wrap page-root hub">
      <Crumbs items={[{ href: "/", label: "Home" }, { label: "AI Tool" }]} />
      <div className="hub-h">
        <h1 className="t-h1 pt ask-h">AI Tool</h1>
        <p className="lede ask-l">Ask about candidates, members of Congress, local offices and elections in {state.name} or any other state.</p>
      </div>
      <AskChat question={question} prompts={hasFullGuide(state) ? SAMPLE_QUESTIONS : federalAskQuestions(state)} state={stateFromParam(params.state) ?? undefined} />
      <Link className="btn" href="/states">Browse all states</Link>
    </div>
  );
}
