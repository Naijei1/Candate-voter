import { deepEqual, equal, ok } from "node:assert/strict";
import test from "node:test";
import { generateStaticParams } from "@/app/states/[state]/page";
import { allPeople, allRaces, heroTelemetry, kyPerson } from "@/lib/view";
import { dayLabel } from "@/lib/client";
import { reports } from "../data/ky-fec-feed-finance.json";
import { fullGuideStates } from "@/lib/model";

test("static state routes cover only the full-guide state slugs", () => {
  const params = generateStaticParams();
  equal(params.length, fullGuideStates().length);
  deepEqual(params.map(row => row.state).sort(), fullGuideStates().map(state => state.slug).sort());
});

test("hero metrics match current races, distinct candidates and sourced FEC reports", () => {
  const filings = reports.filter(row => row.sourceUrl && kyPerson(row.candidateId) && Number.isFinite(Date.parse(row.receiptDate)));
  const latest = Math.max(...filings.map(row => Date.parse(row.receiptDate)));
  const candidates = new Set(allPeople().map(person => person.id).filter(Boolean));
  const metrics = heroTelemetry();
  for (const { value } of metrics) ok(value?.trim() && !/NaN|undefined|^0$/.test(value));
  deepEqual(metrics, [
    { label: "States", value: "50" },
    { label: "Races", value: allRaces().length.toLocaleString("en-US") },
    { label: "Candidates", value: candidates.size.toLocaleString("en-US") },
    { label: "FEC filings", value: filings.length.toLocaleString("en-US") },
    { label: "Latest filing", value: dayLabel(new Date(latest).toISOString().slice(0, 10)) },
  ]);
});
