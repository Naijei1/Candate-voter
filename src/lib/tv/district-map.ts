"use server";

import { outlineMap } from "@/lib/geo/uncovered";
import { isStateCode, stateConfig } from "@/lib/states";
import { federalRecordsFor } from "./federal";

export async function districtMapFor(code: string) {
  if (typeof code !== "string" || !isStateCode(code)) return null;
  const state = stateConfig(code);
  if (!state.enabled) return null;
  const map = outlineMap(code);
  if (!map.districts.length) return null;
  const records = await federalRecordsFor(state);
  return {
    viewBox: map.viewBox,
    districts: map.districts.map(({ district, d, labelX, labelY, bboxW, bboxH, viewWidth, viewHeight }) => {
      const race = records.status === "ok" ? records.races.find((row) => row.office === "house" && row.district === district) : undefined;
      return {
        district, d, labelX, labelY,
        labeled: map.count <= 8 || (bboxW >= viewWidth * 0.05 && bboxH >= viewHeight * 0.05),
        raceId: race?.raceId,
        candidates: race?.candidates.map(({ id, name, party }) => ({ id, name, party })) ?? [],
      };
    }),
  };
}
