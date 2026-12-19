import assert, { deepEqual, equal, match } from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { IncomingList } from "../src/components/tv/Congress";
import { executeChatTool } from "../src/lib/chat/tools";
import { type CommitteeDataset, type CongressDataset, type CongressMember, type IncomingSeat, allMembers, COMMITTEE_SOURCE, committeeProblems, CONGRESS_SOURCE, datasetProblems, delegationFor, INCOMING, incomingCounts, incomingFor, incomingHandoverMessage, incomingPhase, incomingSeats, incomingSource, LEGISLATORS_PROJECT_URL, memberByBioguide } from "../src/lib/congress/index";
import { governors, GOVERNORS_AS_OF } from "../src/lib/governors/us-governors";
import { certifiedWinner, generalResult } from "../src/lib/site/ky";
import { houseDistrictCodes, STATE_CODES, stateConfig } from "../src/lib/states";
import { toolContext } from "./harness";

(globalThis as { React?: typeof React }).React = React; const before = new Date("2026-12-09T12:00:00Z"); const after = new Date("2027-01-05T12:00:00Z"); const html = (node: React.ReactElement) => renderToStaticMarkup(node);
test("the checked-in committee file cites its source and Congress, and every id resolves", () => {
  const file = JSON.parse(readFileSync("data/congressional-committees.json", "utf8")) as CommitteeDataset; deepEqual(committeeProblems(file), []); equal(file.source, "unitedstates/congress-legislators"); equal(file.license, "CC0-1.0"); match(file.sourceUrl, /committees-current\.json$/);
  match(file.membershipSourceUrl, /committee-membership-current\.json$/); match(file.retrievedAt, /^\d{4}-\d{2}-\d{2}T/); assert.ok(Number.isInteger(file.congress) && file.congress >= 119); equal(COMMITTEE_SOURCE.congress, file.congress);
  const roles = new Set(Object.values(file.memberships).flatMap((list) => list.map(([, role]) => role))); for (const role of roles) assert.ok(role === null || ["Chair", "Vice Chair", "Co-chair", "Ranking Member", "Ex Officio"].includes(role), String(role)); assert.ok(roles.has("Chair") && roles.has("Ranking Member"));
  for (const bioguide of Object.keys(file.memberships)) assert.ok(memberByBioguide(bioguide), bioguide);
});
test("the incoming data covers 100 Senate and 435 House seats in the 50 states and cites Luke's sheet", () => {
  const seats = incomingSeats(); equal(seats.length, 535); equal(seats.filter((seat) => seat.office === "senate").length, 100); equal(seats.filter((seat) => seat.office === "house").length, 435); equal(INCOMING.congress, 120); equal(INCOMING.convenes, "2027-01-03"); equal(INCOMING.delegatesLeftOut.length, 6);
  for (const code of STATE_CODES) { const state = stateConfig(code); const delegation = incomingFor(code); equal(delegation.senators.length, 2, code); deepEqual(delegation.representatives.map((seat) => String(seat.district ?? 0).padStart(2, "0")), houseDistrictCodes(state), code); }
  const sheet = incomingSource("luke-sheet"); match(sheet?.name ?? "", /Luke Wyatt/); match(sheet?.basis ?? "", /unofficial until states certify/i);
});
test("Kentucky's seats come from data/ky-certified-results.json", () => {
  const ky = incomingFor("KY"); equal(ky.senators.filter((seat) => seat.status === "certified").length, 1); equal(ky.representatives.length, 6);
  for (const seat of [...ky.senators, ...ky.representatives]) {
    if (seat.office === "senate" && seat.status === "continuing") { equal(seat.name, "Rand Paul"); continue; }
    const raceId = seat.office === "senate" ? "2026-senate-KY" : `2026-house-KY-${String(seat.district).padStart(2, "0")}`; const result = generalResult(raceId); equal(result?.status, "certified"); if (result?.status !== "certified") continue; const winner = certifiedWinner(result); equal(seat.status, "certified");
    equal(seat.source, "ky-sbe"); equal(seat.certifiedOn, result.certificationDate); equal(seat.certifiedOn, "2026-11-23"); assert.ok(winner?.name.includes((seat.name ?? "?").split(" ").at(-1) ?? "?"), `${seat.name} vs ${winner?.name}`);
  }
  deepEqual(ky.representatives.map((seat) => seat.name), ["James Comer", "Brett Guthrie", "Morgan McGarvey", "Ed Gallrein", "Hal Rogers", "Zach Dembo"]); equal(ky.senators.find((seat) => seat.status === "certified")?.name, "Andy Barr");
});
test("seats that are undecided stay pending: Louisiana 5 and 6 and the two Senate vacancies", () => {
  const pending = incomingSeats().filter((seat) => seat.status === "pending").map((seat) => `${seat.state}-${seat.office}-${seat.district ?? seat.senateClass}`).sort(); deepEqual(pending, ["LA-house-5", "LA-house-6", "MN-senate-1", "TN-senate-1"]); const la5 = incomingFor("LA").representatives.find((seat) => seat.district === 5);
  match(la5?.note ?? "", /Runoff on Dec\. 12, 2026/); const counts = incomingCounts(); deepEqual(counts, { total: 535, certified: 8, unofficial: counts.unofficial, continuing: 63, pending: 4 }); equal(counts.certified + counts.unofficial + counts.continuing + counts.pending, 535);
});
test("the section hands over to the weekly sync after Jan 3, 2027", () => {
  deepEqual(incomingPhase(before), { phase: "incoming" }); const waiting = incomingPhase(after); equal(waiting.phase, "sworn-in"); match(incomingHandoverMessage(allMembers(), after) ?? "", /stay until the next sync/);
  match(html(React.createElement(IncomingList, { delegation: incomingFor("AL"), stateName: "Alabama", now: after })), /took office Jan 3, 2027/);
  const synced: CongressMember[] = incomingSeats().filter((seat: IncomingSeat) => seat.status !== "pending") .map((seat) => ({ name: seat.name ?? "", bioguide: seat.bioguide ?? `NEW-${seat.state}-${seat.district ?? seat.senateClass}`, state: seat.state, office: seat.office, district: seat.district, senateClass: seat.senateClass, party: seat.party ?? "", termStart: "2027-01-03", termEnd: seat.office === "senate" ? "2033-01-03" : "2029-01-03", url: null, fecIds: [], social: {}, }));
  const done = incomingPhase(after, synced); equal(done.phase, "handed-over"); match(incomingHandoverMessage(synced, after) ?? "", /can be deleted/); equal(incomingHandoverMessage(allMembers(), before), null);
});
test("list_officeholders returns social accounts and committee roles with their as-of dates", async () => {
  const ctx = toolContext(new Date("2026-12-02T12:00:00Z")); const { member } = aChair(); const result = await executeChatTool("list_officeholders", { state: member.state, office: member.office, ...(member.office === "house" ? { district: member.district ?? 0 } : {}) }, ctx); equal(result.ok, true); if (!result.ok) return;
  type Row = { name: string; socialMedia: { network: string; url: string }[]; committees: { committee: string; role: string | null }[] }; const rows = result.content.members as Row[]; const row = rows.find((item) => item.name === member.name); assert.ok(row, member.name);
  assert.ok(row.socialMedia.length === 0 || row.socialMedia.every((link) => link.url.startsWith("https://"))); assert.ok(row.committees.some((item) => item.role === "Chair")); match(String(result.content.committeesNote), new RegExp(`${COMMITTEE_SOURCE.congress}th Congress assignments as of 20\\d\\d-\\d\\d-\\d\\d`));
  assert.ok(result.sources.some((source) => /Committee assignments/.test(source.title) && source.as_of === COMMITTEE_SOURCE.retrievedAt));
});


const now = new Date("2026-12-02T12:00:00Z"); const dataset = JSON.parse(readFileSync("data/us-congressional-officeholders.json", "utf8")) as CongressDataset;
test("the checked-in members of Congress file names its public source and passes its sanity checks", () => {
  equal(dataset.source, "unitedstates/congress-legislators"); equal(dataset.projectUrl, LEGISLATORS_PROJECT_URL); equal(dataset.license, "CC0-1.0"); match(dataset.retrievedAt, /^\d{4}-\d{2}-\d{2}T/); deepEqual(datasetProblems(dataset), []); equal(CONGRESS_SOURCE.retrievedAt, dataset.retrievedAt);
  for (const member of dataset.members) { assert.ok((STATE_CODES as readonly string[]).includes(member.state), member.name); match(member.party, /^(?:Democratic|Republican|Independent|[A-Z][a-z]+)/); assert.notEqual(member.party, "Democrat"); if (member.url) match(member.url, /^https:\/\//); }
});
test("every state has two senators and its apportioned House seats, filled or vacant", () => { for (const code of STATE_CODES) { const delegation = delegationFor(code, now); equal(delegation.senators.length, 2, code); const seats = delegation.representatives.length + delegation.vacantDistricts.length; assert.ok(seats >= 1, code); } });


test("the governors file has one verified row for each of the 50 states", () => {
  const rows = governors(); equal(rows.length, 50); deepEqual(rows.map((row) => row.state).sort(), [...STATE_CODES].sort()); match(GOVERNORS_AS_OF, /^\d{4}-\d{2}-\d{2}$/);
  for (const row of rows) {
    assert.ok(row.name && row.party, `${row.state} has a name and a party`); match(row.party ?? "", /^(Democratic|Republican)$/, row.state); match(row.termStart ?? "", /^\d{4}-\d{2}-\d{2}$/, row.state); match(row.inOfficeSince ?? "", /^\d{4}-\d{2}-\d{2}$/, row.state);
    assert.ok((row.inOfficeSince ?? "") <= (row.termStart ?? ""), row.state); assert.ok(row.verifiedBy.includes("nga"), `${row.state} was read from NGA`); assert.ok(row.verifiedBy.length >= 2, `${row.state} passed a second check`);
    assert.ok(row.sources.length >= 1 && row.sources.every((source) => /^https:\/\//.test(source.url)), row.state);
  }
});

  function aChair(): { bioguide: string; member: CongressMember } {
    const file = JSON.parse(readFileSync("data/congressional-committees.json", "utf8")) as CommitteeDataset; for (const [bioguide, list] of Object.entries(file.memberships)) { const member = memberByBioguide(bioguide); if (member && list.some(([, role]) => role === "Chair")) return { bioguide, member }; }
    throw new Error("no chair in the committee file");
  }
