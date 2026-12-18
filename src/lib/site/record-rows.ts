export const VISIBLE_ROWS = 6;

export function splitRecordRows<T>(rows: readonly T[]): { head: T[]; rest: T[] } {
  const cut = rows.length > VISIBLE_ROWS + 2 ? VISIBLE_ROWS : rows.length;
  return { head: rows.slice(0, cut), rest: rows.slice(cut) };
}
