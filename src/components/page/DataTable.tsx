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
    <table className={className ?? "rtab w-full [border-collapse:collapse] text-[16px] mt-[16px] vid-t"}>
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
