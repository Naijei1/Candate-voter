import { pageMeta } from "@/lib/core/index"; import { Button } from "@/components/ui"; import { AskChat } from "@/components/chat/AskChat"; import { PageShell } from "@/components/page/PageShell";
import { SAMPLE_QUESTIONS } from "@/components/tv/home/HomeHero"; import { federalAskQuestions } from "@/lib/chat/browser";
import { DEFAULT_STATE, hasFullGuide, stateConfig, stateFromParam } from "@/lib/states";
export const metadata = pageMeta({ title: "AI Tool", path: "/ask" });
type PageProps = { searchParams: Promise<{ q?: string | string[]; state?: string | string[] }> };
export default async function AskPage({ searchParams }: PageProps) { const params = await searchParams; const raw = params.q; const question = (Array.isArray(raw) ? raw[0] : raw)?.trim().slice(0, 300) ?? ""; const state = stateConfig(stateFromParam(params.state) ?? DEFAULT_STATE);
  return (<PageShell title="AI Tool" crumbs={[{href:"/",label:"Home"},{label:"AI Tool"}]} lede={`Ask about candidates, members of Congress, local offices and elections in ${state.name} or any other state.`}>
      <div className="mt-8"><AskChat question={question} prompts={hasFullGuide(state) ? SAMPLE_QUESTIONS : federalAskQuestions(state)} state={stateFromParam(params.state) ?? undefined} /></div> <div className="mt-4 flex flex-wrap gap-3"><Button variant="secondary" href="/states">Browse all states</Button></div></PageShell>); }
