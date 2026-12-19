"use client";
import { Button } from "@/components/ui";

import { Icon } from "@/components/ui/Icon";

export default function ErrorBoundary({ reset }: { reset: () => void }) {
  return (
    <div className="wrap [@media(max-width:760px)]:[padding-inline:16px] [margin:0_auto] [max-width:calc(var(--content)_+_2_*_var(--gutter))] [padding-inline:var(--gutter)] [&.page-top]:[padding-top:var(--page-top)] [&.page-top_>_h1:first-child]:mt-0 [&.page-top_>_.crumbs_+_h1]:mt-0">
      <h1 className="t-h1 [&.pt]:mt-[8px] [@media(max-width:760px)]:text-[36px] [@media(max-width:760px)]:[body:has(.chead)_&.pt]:text-[28px] [@media(max-width:760px)]:[body:has(.chead)_&.pt]:pt-[12px] [text-wrap:balance] text-(--text) [font:700_var(--fs-5)/1.15_var(--serif)] tracking-[-.02em] pt [p&]:text-[16px] [p&]:leading-[1.45] [&:has(~_.pmore[open])]:hidden font-semibold [&.rep]:text-(--text) [&.dem]:text-(--text) [&.ind]:text-(--text) [&.oth]:text-(--text) [&.wi]:text-(--text) [&.lib]:text-(--text) [&.kp]:text-(--text)">This page didn’t load</h1>
      <div className="alert flex gap-[12px] p-[16px] [border-radius:var(--r)] [border:1px_solid_color-mix(in_srgb,_var(--err)_45%,_transparent)] [background:color-mix(in_srgb,_var(--err)_7%,_var(--surface))] [&_.ic]:text-(--err) [&_p]:text-(--ink-2) [&_p]:[margin:4px_0_12px]" role="alert">
        <Icon name="warn" />
        <div>
          <b>A source did not respond.</b>
          <p>Try again in a moment.</p>
          <Button variant="secondary" size="sm" type="button" onClick={reset}>
            <Icon name="retry" size="sm" />
            Try again
          </Button>
        </div>
      </div>
    </div>
  );
}
