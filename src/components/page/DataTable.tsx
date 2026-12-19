import type { ReactNode, Key } from "react";

type Column<T> = {
  label: string;
  render: (row: T) => ReactNode;
  hideLabel?: boolean;
  rowHeader?: boolean;
  className?: string;
  headerClassName?: string;
};

type Props<T> = {
  rows: readonly T[];
  cols: Column<T>[];
  keyOf: (row: T) => Key;
  empty?: ReactNode;
  caption?: string;
  searchText?: (row: T) => string;
  rowId?: (row: T) => string;
  className?: string;
};

export function DataTable<T>({ rows, cols, keyOf, empty, caption, searchText, rowId, className }: Props<T>) {
  if (!rows.length && empty != null) return empty;
  return (
    <table className={className ?? "rtab w-full [border-collapse:collapse] text-[16px] [&_th]:text-left [&_th]:[vertical-align:top] [&_th]:[padding:12px_16px_12px_0] [&_th]:[border-bottom:1px_solid_var(--border)] [&_td]:text-left [&_td]:[vertical-align:top] [&_td]:[padding:12px_16px_12px_0] [&_td]:[border-bottom:1px_solid_var(--border)] [&_thead_th]:[font:700_14px/1.3_var(--sans)] [&_thead_th]:text-(--text-muted) [&_thead_th]:[border-bottom-color:var(--border-strong)] [&_tbody_th]:font-semibold [&_tbody_th]:text-(--text) [&_td]:text-(--text-muted) [@media(max-width:600px)]:[&_thead]:absolute [@media(max-width:600px)]:[&_thead]:w-[1px] [@media(max-width:600px)]:[&_thead]:h-[1px] [@media(max-width:600px)]:[&_thead]:overflow-hidden [@media(max-width:600px)]:[&_thead]:[clip:rect(0_0_0_0)] [@media(max-width:600px)]:block [@media(max-width:600px)]:[&_tbody]:block [@media(max-width:600px)]:[&_tr]:block [@media(max-width:600px)]:[&_tr]:[padding:12px_0] [@media(max-width:600px)]:[&_tr]:[border-bottom:1px_solid_var(--border)] [@media(max-width:600px)]:[&_th]:block [@media(max-width:600px)]:[&_th]:[padding:2px_0] [@media(max-width:600px)]:[&_th]:[border:0] [@media(max-width:600px)]:[&_td]:block [@media(max-width:600px)]:[&_td]:[padding:2px_0] [@media(max-width:600px)]:[&_td]:[border:0] [@media(max-width:600px)]:[&_td:empty]:hidden mt-[16px] vid-t [&_th_a]:font-semibold [&_th_a]:inline-block [&_th_a]:[padding-block:12px] [&_th_a]:[margin-block:-12px] [&_td_a]:inline-block [&_td_a]:[padding-block:12px] [&_td_a]:[margin-block:-12px]"}>
      {caption && <caption className="sr">{caption}</caption>}
      <thead>
        <tr>
          {cols.map((col, index) => <th key={`${col.label}-${index}`} scope="col" className={col.headerClassName}>{col.label}</th>)}
        </tr>
      </thead>
      <tbody>
        {rows.map(row => (
          <tr key={keyOf(row)} id={rowId?.(row)} data-s={searchText?.(row)}>
            {cols.map((col, index) => col.rowHeader ? (
              <th key={`${col.label}-${index}`} scope="row" className={col.className}>{col.render(row)}</th>
            ) : (
              <td key={`${col.label}-${index}`} data-label={col.hideLabel ? undefined : col.label} className={col.className}>{col.render(row)}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
