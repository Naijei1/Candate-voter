import { consolidateSamePersonDuplicates } from "../src/lib/data/consolidate";
import { createDynamoRepository } from "../src/lib/data/repository";
import type { FederalOffice } from "../src/lib/types";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const cycleFlag = args.indexOf("--cycle");
const cycles =
  cycleFlag >= 0 && args[cycleFlag + 1]
    ? args[cycleFlag + 1]!.split(",").map((value) => Number(value.trim())).filter((year) => Number.isInteger(year))
    : [2024, 2026, 2028];

const officeFlag = args.indexOf("--office");
const officeArg = officeFlag >= 0 ? args[officeFlag + 1] : "all";
const office = officeArg === "president" || officeArg === "senate" || officeArg === "house" || officeArg === "all"
  ? officeArg
  : "all";

const result = await consolidateSamePersonDuplicates(
  createDynamoRepository(),
  cycles,
  { apply, office: office as FederalOffice | "all" },
);

console.log(
  JSON.stringify(
    {
      dryRun: result.dryRun,
      cycles,
      groups: result.plans.length,
      copiedFilings: result.copiedFilings,
      plans: result.plans,
    },
    null,
    2,
  ),
);
