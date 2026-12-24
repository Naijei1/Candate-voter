import { dayLabel } from "./model";
import { nationalMoney } from "./nationalFinance";
import { CONGRESS_SOURCE, GOVERNORS_AS_OF } from "./officials";

export type DataFreshness = {
  congress: string;
  governors: string;
  money: string;
};

export function dataFreshness(): DataFreshness {
  const money = nationalMoney();
  return {
    congress: CONGRESS_SOURCE.retrievedAt.slice(0, 10),
    governors: GOVERNORS_AS_OF,
    money: money.through ?? money.retrievedAt.slice(0, 10),
  };
}

export function freshnessLine(dates = dataFreshness()): string {
  return `Congress checked ${dayLabel(dates.congress)}. Governors checked ${dayLabel(dates.governors)}. Campaign money through ${dayLabel(dates.money)}.`;
}
