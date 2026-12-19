import { pageMeta } from "@/lib/core/meta";
import { Button } from "@/components/ui";
import { AskChat } from "@/components/chat/AskChat";
import { Crumbs } from "@/components/ui/Guide";
import { SAMPLE_QUESTIONS } from "@/components/tv/home/HomeAsk";
import { federalAskQuestions } from "@/lib/chat/state-copy";
import { DEFAULT_STATE, hasFullGuide, stateConfig, stateFromParam } from "@/lib/states";

export const metadata = pageMeta({ title: "AI Tool", path: "/ask" });

type PageProps = { searchParams: Promise<{ q?: string | string[]; state?: string | string[] }> };

export default async function AskPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const raw = params.q;
  const question = (Array.isArray(raw) ? raw[0] : raw)?.trim().slice(0, 300) ?? "";
  const state = stateConfig(stateFromParam(params.state) ?? DEFAULT_STATE);
  return (
    <div className="wrap [margin:0_auto] [max-width:calc(var(--content)_+_2_*_var(--gutter))] [padding-inline:var(--gutter)] page-root hub">
      <Crumbs items={[{ href: "/", label: "Home" }, { label: "AI Tool" }]} />
      <div className="mb-[32px] text-left">
        <h1 className="t-h1 [text-wrap:balance] text-(--text) [font:700_var(--fs-5)/1.15_var(--serif)] tracking-[-.02em] pt font-semibold ask-h text-left [margin-inline:0] mt-[24px]">AI Tool</h1>
        <p className="lede text-[18px] text-(--text-muted) mt-[12px] max-w-[62ch] ask-l text-left [margin-inline:0]">Ask about candidates, members of Congress, local offices and elections in {state.name} or any other state.</p>
      </div>
      <AskChat question={question} prompts={hasFullGuide(state) ? SAMPLE_QUESTIONS : federalAskQuestions(state)} state={stateFromParam(params.state) ?? undefined} />
      <div className="mt-4 flex flex-wrap gap-3">
        <Button variant="secondary" href="/states">Browse all states</Button>
      </div>
    </div>
  );
}
