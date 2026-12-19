"use client";
import { Button } from "@/components/ui";

import { Icon } from "@/components/ui/Icon";

export default function ErrorBoundary({ reset }: { reset: () => void }) {
  return (
    <div className="wrap [margin:0_auto] [max-width:calc(var(--content)_+_2_*_var(--gutter))] [padding-inline:var(--gutter)]">
      <h1 className="t-h1 [text-wrap:balance] text-(--text) [font:700_var(--fs-5)/1.15_var(--serif)] tracking-[-.02em] pt font-semibold">This page didn’t load</h1>
      <div className="alert flex gap-[12px] p-[16px] [border-radius:var(--r)] [border:1px_solid_color-mix(in_srgb,_var(--err)_45%,_transparent)] [background:color-mix(in_srgb,_var(--err)_7%,_var(--surface))]" role="alert">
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
