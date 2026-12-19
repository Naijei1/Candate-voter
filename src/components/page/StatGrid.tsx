import type { ReactNode } from "react";

type Stat = { label: string; value: ReactNode; hint?: ReactNode };

const layouts = { 1: "grid-cols-1", 2: "sm:grid-cols-2", 3: "sm:grid-cols-3", 4: "sm:grid-cols-2 lg:grid-cols-4" };

export function StatGrid({ stats, columns = 4 }: { stats: Stat[]; columns?: keyof typeof layouts }) {
  return (<dl className={`mstats grid gap-4 my-4 ${layouts[columns]}`}>
      {stats.map(({ label, value, hint }) => (<div className="card" key={label}><dt>{label}</dt><dd className="num tabular-nums">{value}</dd>{hint != null && <dd className="muted">{hint}</dd>}</div>))}</dl>);
}
