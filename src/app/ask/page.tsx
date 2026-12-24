import { Suspense } from "react";
import { enabledStates, federalAskQuestions, hasFullGuide, pageMeta } from "@/lib/model";
import { nationalQuestions } from "@/lib/national";
import { Button } from "@/components/ui";
import { AskChat } from "@/components/chat";
import { PageShell } from "@/components/layout";
import { SAMPLE_QUESTIONS } from "@/components/tv/home/HomeView";
import { AskEntry, AskStateName } from "@/components/tv/client/AskEntry";
import { LocationIdle } from "@/components/tv/client/LocationControl";

export const dynamic = "force-static";
export const metadata = pageMeta({ title: "AI Tool", path: "/ask" });

export default function AskPage() {
  const national = nationalQuestions();
  const prompts = Object.fromEntries(enabledStates().map(state => [
    state.code, hasFullGuide(state) ? SAMPLE_QUESTIONS : federalAskQuestions(state)
  ]));
  const lede = <Suspense fallback="Ask about candidates, members of Congress, local offices and elections in all 50 states."><AskStateName /></Suspense>;
  return <PageShell title="AI Tool" crumbs={[{label:"AI Tool"}]} lede={lede}>
    <div className="mt-5 sm:mt-8">
      <Suspense fallback={<AskChat header={<LocationIdle />} prompts={national} savedPlace={null} />}>
        <AskEntry prompts={prompts} national={national} />
      </Suspense>
    </div>
    <div className="mt-4 flex flex-wrap gap-3"><Button variant="secondary" href="/states">Browse all states</Button></div>
  </PageShell>;
}
