import type { CorrectionEvent, StoredCorrection } from "./repository";

export function correctionFields(row: StoredCorrection) {
  const initial: CorrectionEvent = { at: row.createdAt, by: "public", status: "new" };
  return { status: row.status ?? "new", statusLog: row.statusLog?.length ? row.statusLog : [initial] };
}

export function correctionLimit(limit: number) {
  return Math.min(Math.max(Math.floor(limit), 1), 100);
}

export function correctionHistory(row: StoredCorrection, event: CorrectionEvent) {
  return [...row.statusLog, event].slice(-20);
}
