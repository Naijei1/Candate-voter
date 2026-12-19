
import { FUNDING_PARTS, type FundingBreakdown, type FundingPart } from "./finance";
import { shortMoney } from "./site";
const PLAIN_SOURCE: Record<FundingPart, string> = { individuals: "Individual people", committees: "Political action committees (PACs) and other groups", self: "The candidate’s own money", other: "Loans, transfers and refunds", };
export function largestFirst(row: FundingBreakdown): Array<{ key: FundingPart; label: string; className: string; amount: number }> { return FUNDING_PARTS.map((part) => ({ key: part.key, label: PLAIN_SOURCE[part.key], className: part.className, amount: row[part.key] ?? 0 })).filter((part) => part.amount > 0).sort((a, b) => b.amount - a.amount); }
export function lowerFirst(text: string): string { return text.charAt(0).toLowerCase() + text.slice(1); }
export function fundingLabel(name: string, row: FundingBreakdown): string { const parts = largestFirst(row).map((part) => `${lowerFirst(part.label)} ${shortMoney(part.amount)}`); return `${name} raised ${shortMoney(row.receipts ?? 0)}: ${parts.join(", ")}.`; }

