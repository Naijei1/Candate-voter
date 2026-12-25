import { Suspense } from "react";
import { enabledStates, federalAskQuestions, hasFullGuide, pageMeta } from "@/lib/model";
import { nationalQuestions } from "@/lib/national";
import { AskChat } from "@/components/chat";
import { SAMPLE_QUESTIONS } from "@/components/tv/home/HomeView";
import { AskEntry } from "@/components/tv/client/AskEntry";
import { LocationIdle } from "@/components/tv/client/LocationControl";
import { stateRegions } from "@/lib/geo";

export const dynamic = "force-static";
export const metadata = pageMeta({ title: "AI Tool", path: "/ask" });

function AskFallback({ national }: { national: string[] }) {
  return (
    <AskChat
      variant="page"
      header={<div className="ask-strip"><h1 className="ask-h">AI Tool</h1><LocationIdle /></div>}
      intro={<p className="ask-lede">Ask about candidates, members of Congress, local offices and elections in all 50 states.</p>}
      prompts={national}
      savedPlace={null}
    />
  );
}

export default function AskPage() {
  const national = nationalQuestions();
  const prompts = Object.fromEntries(enabledStates().map(state => [
    state.code, hasFullGuide(state) ? SAMPLE_QUESTIONS : federalAskQuestions(state)
  ]));
  return (
    <Suspense fallback={<AskFallback national={national} />}>
      <AskEntry prompts={prompts} national={national} map={stateRegions()} />
    </Suspense>
  );
}
