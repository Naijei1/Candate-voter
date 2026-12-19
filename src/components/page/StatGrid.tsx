import type { ReactNode } from "react";

type Stat = { label: string; value: ReactNode; hint?: ReactNode };

const layouts = {
  1: "grid-cols-1",
  2: "grid-cols-2",
  3: "grid-cols-3 [@media(max-width:1100px)]:grid-cols-[1fr_1fr]",
  4: "grid-cols-[repeat(4,_minmax(0,_1fr))] [@media(max-width:1100px)]:grid-cols-[1fr_1fr]",
};

export function StatGrid({ stats, columns = 4 }: { stats: Stat[]; columns?: keyof typeof layouts }) {
  return (
    <dl className={`mstats grid gap-[16px] [margin:0_0_24px] [&_>_div]:p-[22px] [&_>_div]:rounded-[12px] [&_>_div]:[background:var(--surface)] [&_>_div]:[border:1px_solid_var(--border)] [&_dt]:[font:700_14px/1_var(--sans)] [&_dt]:tracking-normal [&_dt]:text-(--text-muted) [&_dd]:m-0 [&_dd.num]:[font:700_clamp(28px,_3.4vw,_36px)/1.15_var(--sans)] [&_dd.num]:tracking-[-.02em] [&_dd.num]:text-(--text) [&_dd.num]:mt-[12px] [&_dd.num]:whitespace-nowrap [&_dd.num_.unit]:text-[18px] [&_dd.num_.unit]:font-semibold [&_dd.num_.unit]:tracking-normal [@media(max-width:760px)]:gap-[10px] [@media(max-width:760px)]:[&_>_div]:p-[16px] [@media(max-width:380px)]:grid-cols-[1fr] ${layouts[columns]}`}>
      {stats.map(({ label, value, hint }) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd className="num tabular-nums">{value}</dd>
          {hint != null && <dd className="mnote text-[16px] text-(--text-muted) mt-[6px]!">{hint}</dd>}
        </div>
      ))}
    </dl>
  );
}
