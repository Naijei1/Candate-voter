import data from "../../data/us-fec-totals.json";
import { CYCLE, expectedRaceById, partyInfo, shortMoney, stateName } from "./model";
import { fecName } from "./fecName";
import { allMembers } from "./officials";
import { type TickerItem } from "./view";

export type NationalCampaign = {
  candidateId: string;
  name: string;
  party: string;
  state: string;
  office: string;
  district: string | null;
  receipts: number;
  disbursements: number;
  cash: number;
  through: string | null;
};

export type NationalMoney = {
  raised: number;
  spent: number;
  cash: number;
  campaigns: number;
  through: string | null;
  sourceUrl: string;
  retrievedAt: string;
};

export function nationalMoneyLabel(value: number): string {
  if (Math.abs(value) >= 999_500_000) return `$${(value / 1_000_000_000).toFixed(1).replace(/\.0$/, "")} billion`;
  return shortMoney(value);
}

export function nationalMoney(): NationalMoney {
  return {
    raised: data.totals.receipts,
    spent: data.totals.disbursements,
    cash: data.totals.cash,
    campaigns: data.totals.campaigns,
    through: data.through,
    sourceUrl: data.sourceUrl,
    retrievedAt: data.retrievedAt,
  };
}

function raceLabel(row: NationalCampaign): string {
  if (row.office === "S") return `U.S. Senate, ${stateName(row.state)}`;
  if (row.district === "00") return `U.S. House, ${stateName(row.state)} at-large`;
  return `U.S. House, ${stateName(row.state)} District ${Number(row.district)}`;
}

export function campaignDisplayName(row: Pick<NationalCampaign, "candidateId" | "name">): string {
  const holder = allMembers().find((member) => member.fecIds.includes(row.candidateId));
  return holder?.name ?? fecName(row.name);
}

export function nationalTop(office: "senate" | "house"): NationalCampaign[] {
  return office === "senate" ? data.top.senate : data.top.house;
}

export function nationalTicker(): TickerItem[] {
  return [...data.top.senate, ...data.top.house].map((row) => ({
    key: row.candidateId,
    name: campaignDisplayName(row),
    party: partyInfo(row.party).key,
    race: raceLabel(row),
    text: `raised ${shortMoney(row.receipts)} · cash on hand ${shortMoney(row.cash)}`,
  }));
}

type CampaignMoneyRow = { candidateId: string; state: string; office: string; electionYear: number; receipts: number };

export function campaignReceipts(ids: readonly string[], race: { state: string; office: "S" | "H"; cycle: number }): number | null {
  const row = (data.campaigns as CampaignMoneyRow[]).find((item) => ids.includes(item.candidateId) && item.state === race.state && item.office === race.office && item.electionYear === race.cycle);
  if (row == null || !(row.receipts > 0)) return null;
  return row.receipts;
}

export function campaignHref(row: Pick<NationalCampaign, "state" | "office" | "district">): string {
  const district = (row.district ?? "00").padStart(2, "0");
  const raceId = row.office === "S" ? `${CYCLE}-senate-${row.state}` : `${CYCLE}-house-${row.state}-${district}`;
  return expectedRaceById(raceId) ? `/races/${raceId}` : `/states/${row.state.toLowerCase()}`;
}
