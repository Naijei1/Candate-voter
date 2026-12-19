import { Suspense } from "react";
import { enabledStates, federalAskQuestions, hasFullGuide, pageMeta, stateConfig } from "@/lib/model";
import { Button } from "@/components/ui";
import { AskChat } from "@/components/chat";
import { PageShell } from "@/components/layout";
import { SAMPLE_QUESTIONS } from "@/components/tv/home/HomeView";
import { AskEntry, AskStateName } from "@/components/tv/client/AskEntry";

export const dynamic = "force-static";
export const metadata = pageMeta({ title: "AI Tool", path: "/ask" });

export default function AskPage() {
  const prompts = Object.fromEntries(enabledStates().map(state => [
    state.code, hasFullGuide(state) ? SAMPLE_QUESTIONS : federalAskQuestions(state)
  ]));
  const lede = <>Ask about candidates, members of Congress, local offices and elections in <Suspense fallback={stateConfig().name}><AskStateName /></Suspense> or any other state.</>;
  return <PageShell title="AI Tool" crumbs={[{href:"/",label:"Home"},{label:"AI Tool"}]} lede={lede}>
    <div className="mt-8">
      <Suspense fallback={<AskChat prompts={SAMPLE_QUESTIONS} />}>
        <AskEntry prompts={prompts} />
      </Suspense>
    </div>
    <div className="mt-4 flex flex-wrap gap-3"><Button variant="secondary" href="/states">Browse all states</Button></div>
  </PageShell>;
}
