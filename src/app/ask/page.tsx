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
    <div className="wrap [@media(max-width:760px)]:[padding-inline:16px] [margin:0_auto] [max-width:calc(var(--content)_+_2_*_var(--gutter))] [padding-inline:var(--gutter)] [&.page-top]:[padding-top:var(--page-top)] [&.page-top_>_h1:first-child]:mt-0 [&.page-top_>_.crumbs_+_h1]:mt-0 page-root [@media(min-width:761px)]:pt-[32px] [@media(max-width:600px)]:[&_.sec-head]:flex-wrap [@media(max-width:600px)]:[&_.sec-head]:items-start [@media(max-width:760px)]:[&:has(.nf)_>_.lede]:mt-[8px] hub [&_.hs]:pt-[24px] [&_.ab]:[margin-inline:0]">
      <Crumbs items={[{ href: "/", label: "Home" }, { label: "AI Tool" }]} />
      <div className="mb-[32px] text-left">
        <h1 className="t-h1 [&.pt]:mt-[8px] [@media(max-width:760px)]:text-[36px] [@media(max-width:760px)]:[body:has(.chead)_&.pt]:text-[28px] [@media(max-width:760px)]:[body:has(.chead)_&.pt]:pt-[12px] [text-wrap:balance] text-(--text) [font:700_var(--fs-5)/1.15_var(--serif)] tracking-[-.02em] pt [p&]:text-[16px] [p&]:leading-[1.45] [&:has(~_.pmore[open])]:hidden font-semibold [&.rep]:text-(--text) [&.dem]:text-(--text) [&.ind]:text-(--text) [&.oth]:text-(--text) [&.wi]:text-(--text) [&.lib]:text-(--text) [&.kp]:text-(--text) ask-h text-left [margin-inline:0] text-center mt-[24px]">AI Tool</h1>
        <p className="lede text-[18px] text-(--text-muted) mt-[12px] max-w-[62ch] [@media(max-width:760px)]:text-[18px] [@media(max-width:760px)]:[body:has(.chead)_&]:text-[16px] [@media(max-width:760px)]:[body:has(.chead)_&]:[margin-block:4px_8px] [@media(min-width:761px)]:text-[18px] [&.sm]:text-[16px] [&.sm]:mt-0 [&.sm]:mb-[16px] ask-l text-left [margin-inline:0] text-center [margin-inline:auto]">Ask about candidates, members of Congress, local offices and elections in {state.name} or any other state.</p>
      </div>
      <AskChat question={question} prompts={hasFullGuide(state) ? SAMPLE_QUESTIONS : federalAskQuestions(state)} state={stateFromParam(params.state) ?? undefined} />
      <Button variant="secondary" href="/states">Browse all states</Button>
    </div>
  );
}
