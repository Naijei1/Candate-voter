import type { ReactNode } from "react";

type Stat = { label: string; value: ReactNode; hint?: ReactNode };

const layouts = {
  1: "grid-cols-1",
  2: "grid-cols-2",
  3: "grid-cols-3",
  4: "grid-cols-[repeat(4,_minmax(0,_1fr))] [@media(max-width:1100px)]:grid-cols-[1fr_1fr]",
};

export function StatGrid({ stats, columns = 4 }: { stats: Stat[]; columns?: keyof typeof layouts }) {
  return (
    <dl className={`mstats grid gap-[16px] [margin:0_0_24px] ${layouts[columns]}`}>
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
