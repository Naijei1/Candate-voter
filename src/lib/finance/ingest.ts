import { default as snapshot } from "../../../data/ky-fec-breakdown.json";
import { ingestDependencies, defineIngest } from "../ingest/index";
import { remainingMs, delay, parseMoney as money } from "@/lib/core/index";
import { cyclesFromEnv, includesCandidateState } from "../data/model";
import { type VoterRepository } from "../data/repository";
import { FecApiError, type FecClient, candidateTotalsUrl, fecImagePdf, scheduleEUrl, type FinanceDirect, type FinanceOutside, type TotalsWatermark } from "./fec";

export type FundingBreakdown = { candidateId: string; committeeId: string; name: string; status: "ok" | "no-data"; cycle: number; coverageStart: string | null; coverageEnd: string | null; receipts: number | null; individuals: number | null;
  committees: number | null; self: number | null; other: number | null; disbursements: number | null; cash: number | null; sourceUrl: string; apiUrl: string; retrievedAt: string; };
export type FundingPart = "individuals" | "committees" | "self" | "other";

export const FUNDING_PARTS: ReadonlyArray<{ key: FundingPart; label: string; short: string; className: string }> = [ { key: "individuals", label: "Individuals", short: "Individuals", className: "s-i" },
  { key: "committees", label: "PACs and other committees", short: "PACs", className: "s-c" }, { key: "self", label: "Self-funding", short: "Self", className: "s-s" }, { key: "other", label: "Other (transfers, loans, refunds)", short: "Other", className: "s-o" }, ];
function num(value: unknown): number { return typeof value === "number" && Number.isFinite(value) ? value : 0; }
function snapshotDay(value: unknown): string | null { return typeof value === "string" && value.length >= 10 ? value.slice(0, 10) : null; }
function cents(value: number): number { return Math.round(value * 100) / 100; }

export function breakdownFromTotals(input: { candidateId: string; committeeId: string; name: string; cycle: number; totals: Record<string, unknown> | null; retrievedAt: string; }): FundingBreakdown {
  const { candidateId, committeeId, name, cycle, totals, retrievedAt } = input;
  const base = { candidateId, committeeId, name, cycle, sourceUrl: `https://www.fec.gov/data/committee/${committeeId}/?cycle=${cycle}`, apiUrl: `https://api.open.fec.gov/v1/committee/${committeeId}/totals/?cycle=${cycle}`, retrievedAt };
  if (!totals) { return { ...base, status: "no-data", coverageStart: null, coverageEnd: null, receipts: null, individuals: null, committees: null, self: null, other: null, disbursements: null, cash: null }; } const receipts = num(totals.receipts);
  const individuals = num(totals.individual_contributions); const committees = num(totals.other_political_committee_contributions) + num(totals.political_party_committee_contributions);
  const self = num(totals.candidate_contribution) + num(totals.loans_made_by_candidate);
  return { ...base, status: "ok", coverageStart: snapshotDay(totals.coverage_start_date), coverageEnd: snapshotDay(totals.coverage_end_date), receipts: cents(receipts), individuals: cents(individuals), committees: cents(committees), self: cents(self),
    other: cents(Math.max(0, receipts - individuals - committees - self)), disbursements: cents(num(totals.disbursements)), cash: totals.last_cash_on_hand_end_period == null ? null : cents(num(totals.last_cash_on_hand_end_period)) }; }
const ROWS = snapshot.rows as FundingBreakdown[];
export function fundingFor(candidateId: string | null | undefined): FundingBreakdown | null { if (!candidateId) return null; return ROWS.find((row) => row.candidateId === candidateId) ?? null; }
export function fundingRows(): readonly FundingBreakdown[] { return ROWS; }
type FundingSegment = { key: FundingPart; label: string; short: string; className: string; amount: number; percent: number; perMille: number; };

export function fundingSegments(row: FundingBreakdown | null): FundingSegment[] { if (!row || row.status !== "ok" || !row.receipts || row.receipts <= 0) return []; const total = (row.individuals ?? 0) + (row.committees ?? 0) + (row.self ?? 0) + (row.other ?? 0);
  if (total <= 0) return []; return FUNDING_PARTS.flatMap((part) => { const amount = row[part.key] ?? 0; if (amount <= 0) return []; const share = amount / total;
    return [{ ...part, amount, percent: Math.round(share * 100), perMille: Math.max(1, Math.round(share * 1000)) }]; }); }
type FinanceContext = { raceId: string | null; name: string | null; committeeId: string | null; committeeName: string | null; updatedAt: string; };

export function mapCandidateCycleTotal(row: Record<string, unknown>, context: FinanceContext): FinanceDirect | null { const candidateId = text(row.candidate_id); const cycle = year(row.cycle); if (!candidateId || cycle == null) return null;
  const image = text(row.last_beginning_image_number); const filing = fecImagePdf(image);
  return { scope: "cycle", candidateId, raceId: context.raceId, name: context.name, committeeId: context.committeeId, committeeName: context.committeeName, cycle, receipts: money(row.receipts), disbursements: money(row.disbursements),
    cashOnHand: money(row.last_cash_on_hand_end_period) ?? money(row.cash_on_hand_end_period), debts: money(row.last_debts_owed_by_committee) ?? money(row.debts_owed_by_committee), coverageStart: day(row.coverage_start_date),
    coverageEnd: day(row.coverage_end_date), fileNumber: null, sourceUrl: filing ?? candidateTotalsUrl(candidateId, cycle), sourceLabel: filing ? "FEC filing" : "FEC candidate totals", updatedAt: context.updatedAt }; }

export function mapCommitteeReport(row: Record<string, unknown>, context: FinanceContext & { candidateId: string }): FinanceDirect | null { if (row.most_recent === false) return null; const cycle = year(row.cycle);
  const committeeId = text(row.committee_id) ?? context.committeeId; if (cycle == null || !committeeId) return null; const coverageEnd = day(row.coverage_end_date);
  const fileNumber = text(row.file_number) ?? (typeof row.file_number === "number" ? String(row.file_number) : null); const pdf = https(row.pdf_url);
  return { scope: "period", candidateId: context.candidateId, raceId: context.raceId, name: context.name, committeeId, committeeName: text(row.committee_name) ?? context.committeeName, cycle, receipts: money(row.total_receipts_period),
    disbursements: money(row.total_disbursements_period), cashOnHand: money(row.cash_on_hand_end_period), debts: money(row.debts_owed_by_committee), coverageStart: day(row.coverage_start_date), coverageEnd, fileNumber,
    receiptDate: day(row.receipt_date) ?? day(row.filing_date), sourceUrl: pdf, sourceLabel: pdf ? "FEC committee report" : "FEC candidate totals", updatedAt: context.updatedAt }; }

export function mapScheduleEByCandidate(row: Record<string, unknown>, context: { raceId: string | null; candidateName: string | null; updatedAt: string }): FinanceOutside | null { const candidateId = text(row.candidate_id); const committeeId = text(row.committee_id);
  const cycle = year(row.cycle); const total = money(row.total); const support = row.support_oppose_indicator === "S" ? "support" : row.support_oppose_indicator === "O" ? "oppose" : null;
  if (!candidateId || !committeeId || cycle == null || total == null || !support) return null; return { candidateId, raceId: context.raceId, candidateName: context.candidateName, committeeId, committeeName: text(row.committee_name), support, cycle, total,
    count: typeof row.count === "number" && Number.isFinite(row.count) ? row.count : null, sourceUrl: scheduleEUrl({ candidateId, committeeId, cycle, support }), sourceLabel: "FEC independent expenditures", updatedAt: context.updatedAt }; }

function principalCommittee(rows: Record<string, unknown>[]): { committeeId: string; committeeName: string | null } | null { const principal = rows.find((row) => row.designation === "P" || row.committee_designation === "P"); const chosen = principal ?? rows[0];
  if (!chosen) return null; const committeeId = text(chosen.committee_id); if (!committeeId) return null; return { committeeId, committeeName: text(chosen.name) ?? text(chosen.committee_name) }; }
function text(value: unknown): string | null { if (typeof value === "number" && Number.isFinite(value)) return String(value); if (typeof value !== "string") return null; const trimmed = value.trim(); return trimmed ? trimmed : null; }
function year(value: unknown): number | null { const parsed = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN; if (!Number.isInteger(parsed) || parsed < 1980 || parsed > 2100) return null; return parsed; }
function day(value: unknown): string | null { if (typeof value !== "string" || value.length < 10) return null; const text = value.slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : null; }
function https(value: unknown): string | null { if (typeof value !== "string" || !value.startsWith("https://")) return null; return value; }

type TotalsIngestSummary = { startedAt: string; finishedAt: string; candidatesSeen: number; directUpserted: number; periodsUpserted: number; outsideUpserted: number; skipped: number;
  status: "success" | "partial" | "error" | "rate_limited"; error: string | null; httpStatus: number | null; retryAfterMs: number | null; cursorCycle: number | null; cursorCandidateId: string | null; };
type WorkItem = { cycle: number; fecId: string; raceId: string; name: string; state: string; };
type TotalsClient = Pick<FecClient, "getCandidateTotals" | "getCandidateCommittees" | "getScheduleEByCandidate" | "iterateCommitteeReports"> & { iterateCandidateTotals?: FecClient["iterateCandidateTotals"]; };

export async function runTotalsIngest(options: { repo: VoterRepository; fec: TotalsClient; cycles: number[]; states?: ReadonlySet<string>; now?: () => Date; shouldContinue?: () => boolean; }): Promise<TotalsIngestSummary> { const now = options.now ?? (() => new Date());
  const shouldContinue = options.shouldContinue ?? (() => true); const startedAt = now().toISOString(); let candidatesSeen = 0; let directUpserted = 0; let periodsUpserted = 0; let outsideUpserted = 0; let skipped = 0;
  const prior = await options.repo.getTotalsWatermark(); const resume = prior?.lastStatus === "partial" || prior?.lastStatus === "error" || prior?.lastStatus === "rate_limited"; let cursorCycle = resume ? prior?.cursorCycle ?? null : null;
  let cursorCandidateId = resume ? prior?.cursorCandidateId ?? null : null; const save = async (status: TotalsIngestSummary["status"], error: string | null, httpStatus: number | null = null, retryAfterMs: number | null = null) => { const updatedAt = now().toISOString();
    const keepCursor = status !== "success"; await options.repo.saveTotalsWatermark(watermark({ updatedAt, status, error, httpStatus, retryAfterMs, candidatesSeen, directUpserted, periodsUpserted, outsideUpserted, cursorCycle: keepCursor ? cursorCycle : null,
        cursorCandidateId: keepCursor ? cursorCandidateId : null }));
    return { startedAt, finishedAt: updatedAt, candidatesSeen, directUpserted, periodsUpserted, outsideUpserted, skipped, status, error, httpStatus, retryAfterMs, cursorCycle: keepCursor ? cursorCycle : null, cursorCandidateId: keepCursor ? cursorCandidateId : null }; };
  try { const work = await listWork(options.repo, options.cycles, options.states); const listedTotals = await listedTotalsByCandidate(options.fec, work);
    const result = await defineIngest({ pages: work.filter(item => !isAtOrBeforeCursor(item, cursorCycle, cursorCandidateId)), shouldContinue, rows: item => [item], async writeBatch([item]) { candidatesSeen += 1; const updatedAt = now().toISOString();
        const committees = await options.fec.getCandidateCommittees(item.fecId, item.cycle); const principal = principalCommittee(committees); const listedKey = `${item.cycle}#${item.fecId}`;
        const totals = listedTotals ? (listedTotals.get(listedKey) ?? null) : await options.fec.getCandidateTotals(item.fecId, item.cycle); if (totals) {
          const direct = mapCandidateCycleTotal(totals, { raceId: item.raceId, name: item.name, committeeId: principal?.committeeId ?? null, committeeName: principal?.committeeName ?? null, updatedAt });
          if (direct) { await options.repo.upsertFinanceDirect(direct); directUpserted += 1; } else skipped += 1; } if (principal) { for await (const page of options.fec.iterateCommitteeReports(principal.committeeId, item.cycle)) { for (const report of page) {
              const period = mapCommitteeReport(report, { candidateId: item.fecId, raceId: item.raceId, name: item.name, committeeId: principal.committeeId, committeeName: principal.committeeName, updatedAt }); if (!period) continue;
              await options.repo.upsertFinanceDirect(period); periodsUpserted += 1; } } } const outsideRows = await options.fec.getScheduleEByCandidate(item.fecId, item.cycle); for (const row of outsideRows) {
          const outside = mapScheduleEByCandidate(row, { raceId: item.raceId, candidateName: item.name, updatedAt }); if (!outside) { skipped += 1; continue; } await options.repo.upsertFinanceOutside(outside); outsideUpserted += 1; }
      }, async checkpoint(item) { cursorCycle = item.cycle; cursorCandidateId = item.fecId; } }); if (result.partial) return save("partial", "Stopped with time reserved so the next run can continue."); return save("success", null); } catch (error) {
    const fec = error instanceof FecApiError ? error : null; if (fec) { console.error("fec totals request failed", { status: fec.status, retryAfterMs: fec.retryAfterMs }); } const httpStatus = fec?.status ?? null; const retryAfterMs = fec?.retryAfterMs ?? null;
    const message = fec ? `FecApiError HTTP ${fec.status}${retryAfterMs != null ? ` retry-after ${retryAfterMs}ms` : ""}` : error instanceof Error ? error.name : "Error";
    if (fec?.status === 429 && retryAfterMs != null && retryAfterMs > 0 && retryAfterMs <= 60_000 && shouldContinue()) { await delay(retryAfterMs); } const status = fec?.status === 429 ? "rate_limited" : "error";
    try { return await save(status, message, httpStatus, retryAfterMs); } catch {
      return { startedAt, finishedAt: now().toISOString(), candidatesSeen, directUpserted, periodsUpserted, outsideUpserted, skipped, status, error: message, httpStatus, retryAfterMs, cursorCycle, cursorCandidateId }; } } }

async function listWork(repo: VoterRepository, cycles: number[], states?: ReadonlySet<string>): Promise<WorkItem[]> { const work: WorkItem[] = []; const seen = new Set<string>(); for (const cycle of [...cycles].sort((a, b) => a - b)) {
    const races = await repo.listRacesByCycle(cycle); for (const race of races) { if (race.cycle !== cycle || !includesCandidateState(states, race.state)) continue; const candidates = await repo.listCandidatesForRace(race.raceId); for (const candidate of candidates) {
        const fecId = candidate.fecCandidateId; if (!fecId) continue; const key = `${cycle}#${fecId}`; if (seen.has(key)) continue; seen.add(key); work.push({ cycle, fecId, raceId: candidate.raceId, name: candidate.displayName, state: race.state ?? "" }); } } }
  work.sort((a, b) => a.cycle - b.cycle || a.fecId.localeCompare(b.fecId)); return work; }

async function listedTotalsByCandidate(fec: TotalsClient, work: readonly WorkItem[]): Promise<Map<string, Record<string, unknown> | null> | null> { if (!fec.iterateCandidateTotals) return null; const totals = new Map<string, Record<string, unknown> | null>();
  const groups = new Set(work.map((item) => `${item.cycle}#${item.state}`)); for (const group of groups) { const [cycleText, state] = group.split("#"); if (!state) continue; const cycle = Number(cycleText);
    for await (const page of fec.iterateCandidateTotals({ cycle, state: state ?? "" })) { for (const row of page) { const id = typeof row.candidate_id === "string" ? row.candidate_id : ""; if (id) totals.set(`${cycle}#${id}`, row); } } }
  for (const item of work) { const key = `${item.cycle}#${item.fecId}`; if (!totals.has(key)) totals.set(key, null); } return totals; }

function isAtOrBeforeCursor(item: WorkItem, cycle: number | null, candidateId: string | null): boolean { if (cycle == null || !candidateId) return false; if (item.cycle < cycle) return true;
  if (item.cycle === cycle && item.fecId <= candidateId) return true; return false; }

function watermark(input: { updatedAt: string; status: TotalsWatermark["lastStatus"]; error: string | null; httpStatus: number | null; retryAfterMs: number | null; candidatesSeen: number; directUpserted: number; periodsUpserted: number;
  outsideUpserted: number; cursorCycle: number | null; cursorCandidateId: string | null; }): TotalsWatermark {
  return { source: "fec-totals", lastRunAt: input.updatedAt, lastStatus: input.status, lastError: input.error, httpStatus: input.httpStatus, retryAfterMs: input.retryAfterMs, candidatesSeen: input.candidatesSeen,
    directUpserted: input.directUpserted, periodsUpserted: input.periodsUpserted, outsideUpserted: input.outsideUpserted, cursorCycle: input.cursorCycle, cursorCandidateId: input.cursorCandidateId, updatedAt: input.updatedAt }; }
const TOTALS_TIME_RESERVE_MS = 60_000; type LambdaContext = { getRemainingTimeInMillis?: () => number; }; const dependencies = ingestDependencies(0);

export async function handler(event: unknown = {}, context?: LambdaContext): Promise<TotalsIngestSummary> { void event; return runTotalsIngest({ ...dependencies(), cycles: cyclesFromEnv(),
    shouldContinue: () => remainingMs(context, TOTALS_TIME_RESERVE_MS + 1) > TOTALS_TIME_RESERVE_MS }); }
