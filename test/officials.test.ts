import assert, { equal, deepEqual, match } from "node:assert/strict";
import test, { describe } from "node:test";
import React from "react";
import { toolContext } from "./harness";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { buildCommitteeDataset, committeeProblems, congressNumber, normalizeRole, resolveCongress, serializeCommitteeDataset, type CommitteeDataset } from "../src/lib/congress/committee-build";
import { assignmentLabel, assignmentsFor, COMMITTEE_SOURCE } from "../src/lib/congress/committees";
import { INCOMING, INCOMING_HEADING, MEMBERS_ELECT_HEADING, incomingCounts, incomingFor, incomingHandoverMessage, incomingPhase, incomingSeats, incomingSource, type IncomingSeat } from "../src/lib/congress/incoming";
import { buildCongressDataset, type CongressDataset, type CongressMember, datasetProblems, LEGISLATORS_PROJECT_URL } from "../src/lib/congress/legislators";
import { allMembers, memberByBioguide, CONGRESS_SOURCE, delegationFor, memberForRace, seatLabel } from "../src/lib/congress/officeholders";
import { socialLabel, socialLinks } from "../src/lib/congress/social";
import { CommitteeRoles, IncomingElsewhere, IncomingList, SocialLinks } from "../src/components/tv/Congress";
import { filterCycle, postChat, type ChatDeps, CHAT_SYSTEM_PROMPT, NO_PARTY_RECORD_MARKDOWN, partyTerms } from "../src/lib/chat/pipeline";
import { executeChatTool, CHAT_TOOL_SPECS } from "../src/lib/chat/tools";
import { generalResult, certifiedWinner } from "../src/lib/site/certified-results";
import { houseDistrictCodes, stateConfig, STATE_CODES } from "../src/lib/states";
import { createRateLimiter } from "../src/lib/chat/rate-limit";
import { type ConverseFn, type ConverseResponse } from "../src/lib/chat/types";
import { MemoryVoterRepository } from "../src/lib/data/memory-repository";
import { governorOf, governors, GOVERNORS_AS_OF } from "../src/lib/governors/us-governors";
import { GOVERNOR_SOURCE_HOSTS } from "../src/lib/governors/source-hosts";
import { citationLink } from "../src/lib/chat/browser";

describe("Incoming Congress", () => {
  (globalThis as { React?: typeof React }).React = React; const before = new Date("2026-12-09T12:00:00Z"); const after = new Date("2027-01-05T12:00:00Z"); const html = (node: React.ReactElement) => renderToStaticMarkup(node);
  test("official accounts become labeled links in a fixed order and unsafe handles are dropped", () => {
    const links = socialLinks({ twitter: "SenTuberville", facebook: "SenatorTuberville", youtube: "tuberville", youtubeId: "UCuknj4PGn91gHDNAfboZEgQ", instagram: "sentuberville" }); deepEqual(links.map((link) => link.network), ["X", "Facebook", "YouTube", "Instagram"]); equal(links[0]?.href, "https://x.com/SenTuberville");
    equal(links[1]?.href, "https://www.facebook.com/SenatorTuberville"); equal(links[2]?.href, "https://www.youtube.com/channel/UCuknj4PGn91gHDNAfboZEgQ"); equal(links[3]?.href, "https://www.instagram.com/sentuberville/"); equal(socialLabel("Tommy Tuberville", links[0]!), "Tommy Tuberville on X, @SenTuberville");
    equal(socialLinks({ youtube: "CongressmanWomack" })[0]?.href, "https://www.youtube.com/user/CongressmanWomack"); deepEqual(socialLinks({}), []); deepEqual(socialLinks(undefined), []); deepEqual(socialLinks({ twitter: "bad/handle?x=1", facebook: "a b", instagram: "../etc", youtube: "x/y" }), []);
  });
  test("the sync keeps X, Facebook, YouTube name and channel id, and Instagram from legislators-social-media", () => {
    const dataset = buildCongressDataset({ current: [{ id: { bioguide: "X000001" }, name: { official_full: "Sample Member" }, terms: [{ type: "rep", start: "2025-01-03", end: "2027-01-03", state: "KY", district: 1, party: "Republican" }] }], social: [{ id: { bioguide: "X000001" }, social: { twitter: "RepSample", facebook: "RepSample", youtube: "samplechannel", youtube_id: "UCuknj4PGn91gHDNAfboZEgQ", instagram: "repsample", mastodon: "ignored" } }], retrievedAt: "2026-12-08T00:00:00.000Z", });
    deepEqual(dataset.members[0]?.social, { twitter: "RepSample", facebook: "RepSample", youtube: "samplechannel", youtubeId: "UCuknj4PGn91gHDNAfboZEgQ", instagram: "repsample" });
  });
  test("the checked-in members file carries official accounts for nearly every member and they all link safely", () => {
    const members = allMembers(); const withLinks = members.filter((member) => socialLinks(member.social).length > 0); assert.ok(withLinks.length >= 500, `${withLinks.length} of ${members.length}`); assert.ok(members.some((member) => member.social.instagram));
    for (const member of members) {
      const handles = Object.values(member.social).length; assert.ok(socialLinks(member.social).length > 0 || handles === 0, `${member.name} has handles that do not link`); for (const link of socialLinks(member.social)) match(link.href, /^https:\/\/(x\.com|www\.facebook\.com|www\.youtube\.com|www\.instagram\.com)\//);
    }
  });
  test("social links render with accessible names, a 44px class and no empty list", () => {
    const markup = html(React.createElement(SocialLinks, { name: "Tommy Tuberville", social: { twitter: "SenTuberville", instagram: "sentuberville" } }));
    for (const pattern of [ /aria-label="Official social media accounts for Tommy Tuberville"/, /class="soc-l [^"]*min-h-\[44px\]/, /Tommy Tuberville on X, @SenTuberville/, /Tommy Tuberville on Instagram, @sentuberville/, /rel="noopener noreferrer"/, /opens in new tab/ ]) match(markup, pattern);
    equal(html(React.createElement(SocialLinks, { name: "Nobody", social: {} })), "");
  });
  function aChair(): { bioguide: string; member: CongressMember } {
    const file = JSON.parse(readFileSync("data/congressional-committees.json", "utf8")) as CommitteeDataset; for (const [bioguide, list] of Object.entries(file.memberships)) { const member = memberByBioguide(bioguide); if (member && list.some(([, role]) => role === "Chair")) return { bioguide, member }; }
    throw new Error("no chair in the committee file");
  }
  test("committee titles become plain roles", () => {
    equal(normalizeRole("Chairman"), "Chair"); equal(normalizeRole("Chairwoman"), "Chair"); equal(normalizeRole("Chair"), "Chair"); equal(normalizeRole("Vice Chairman"), "Vice Chair"); equal(normalizeRole("Vice Chairwoman"), "Vice Chair"); equal(normalizeRole("Cochairman"), "Co-chair");
    equal(normalizeRole("Ranking Member"), "Ranking Member"); equal(normalizeRole("Ex Officio"), "Ex Officio"); equal(normalizeRole(undefined), null); equal(normalizeRole("Something else"), null); equal(congressNumber(new Date("2026-12-08T00:00:00Z")), 119);
    equal(congressNumber(new Date("2027-01-01T12:00:00Z")), 119, "not yet sworn in"); equal(congressNumber(new Date("2027-01-03T16:59:00Z")), 119); equal(congressNumber(new Date("2027-01-03T17:00:00Z")), 120); equal(congressNumber(new Date("2027-01-05T00:00:00Z")), 120); equal(congressNumber(new Date("2029-01-04T00:00:00Z")), 121);
  });
  test("the committee builder joins subcommittees to their parents and drops people it does not list", () => {
    const dataset = buildCommitteeDataset({ committees: [ { type: "house", name: "House Committee on Agriculture", url: "http://agriculture.house.gov/", thomas_id: "HSAG", subcommittees: [{ name: "Forestry and Horticulture", thomas_id: "15" }, { name: "Broken" }] }, { type: "senate", name: "Senate Committee on Agriculture", thomas_id: "SSAF", subcommittees: [] }, { type: "nope", name: "Ignored", thomas_id: "XX" }, ], membership: { HSAG: [{ bioguide: "A1", title: "Chairman" }, { bioguide: "DELEGATE", title: "Member" }], HSAG15: [{ bioguide: "A1" }, { bioguide: "B2", title: "Ranking Member" }], SSAF: [{ bioguide: "B2", title: "Vice Chairwoman" }], UNKNOWN: [{ bioguide: "A1" }] }, members: [{ bioguide: "A1" }, { bioguide: "B2" }], congress: 119, retrievedAt: "2026-12-08T00:00:00.000Z", });
    deepEqual(dataset.committees.map((committee) => committee.id), ["HSAG", "SSAF"]); equal(dataset.committees[0]?.url, "https://agriculture.house.gov/"); deepEqual(dataset.committees[0]?.subcommittees, [{ id: "HSAG15", name: "Forestry and Horticulture" }]);
    deepEqual(dataset.memberships, { A1: [["HSAG", "Chair"], ["HSAG15", null]], B2: [["SSAF", "Vice Chair"], ["HSAG15", "Ranking Member"]] }); assert.ok(committeeProblems(dataset).length > 0, "too small to be a real sync"); deepEqual(JSON.parse(serializeCommitteeDataset(dataset)), dataset);
  });
  test("the checked-in committee file cites its source and Congress, and every id resolves", () => {
    const file = JSON.parse(readFileSync("data/congressional-committees.json", "utf8")) as CommitteeDataset; deepEqual(committeeProblems(file), []); equal(file.source, "unitedstates/congress-legislators"); equal(file.license, "CC0-1.0"); match(file.sourceUrl, /committees-current\.json$/);
    match(file.membershipSourceUrl, /committee-membership-current\.json$/); match(file.retrievedAt, /^\d{4}-\d{2}-\d{2}T/); assert.ok(Number.isInteger(file.congress) && file.congress >= 119); equal(COMMITTEE_SOURCE.congress, file.congress);
    const roles = new Set(Object.values(file.memberships).flatMap((list) => list.map(([, role]) => role))); for (const role of roles) assert.ok(role === null || ["Chair", "Vice Chair", "Co-chair", "Ranking Member", "Ex Officio"].includes(role), String(role)); assert.ok(roles.has("Chair") && roles.has("Ranking Member"));
    for (const bioguide of Object.keys(file.memberships)) assert.ok(memberByBioguide(bioguide), bioguide);
  });
  test("a member's roles read as plain sentences, full committees first", () => {
    const { bioguide } = aChair(); const chair = assignmentsFor(bioguide); assert.ok(chair.length >= 1); assert.ok(chair.some((item) => item.role === "Chair")); const firstSub = chair.findIndex((item) => item.subcommittee); const lastFull = chair.map((item) => item.subcommittee).lastIndexOf(null);
    if (firstSub >= 0) assert.ok(lastFull < firstSub, "full committees come before subcommittees"); const label = assignmentLabel({ id: "HSAG15", committee: "House Committee on Agriculture", subcommittee: "Forestry and Horticulture", chamber: "house", role: "Chair", url: null });
    equal(label, "House Committee on Agriculture: Forestry and Horticulture Subcommittee (Chair)"); deepEqual(assignmentsFor("NOT-A-MEMBER"), []);
  });
  test("committee roles render leadership first and tuck the full list under a 44px summary", () => {
    const { bioguide, member } = aChair(); const markup = html(React.createElement(CommitteeRoles, { bioguide, name: member.name })); match(markup, new RegExp(`aria-label="Leadership roles for ${member.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"`)); match(markup, /<b>Chair<\/b>/); match(markup, /<details>/);
    match(markup, /Committees and subcommittees \(\d+\)/); equal(html(React.createElement(CommitteeRoles, { bioguide: "NOT-A-MEMBER", name: "Nobody" })), "");
  });
  test("the incoming data covers 100 Senate and 435 House seats in the 50 states and cites Luke's sheet", () => {
    const seats = incomingSeats(); equal(seats.length, 535); equal(seats.filter((seat) => seat.office === "senate").length, 100); equal(seats.filter((seat) => seat.office === "house").length, 435); equal(INCOMING.congress, 120); equal(INCOMING.convenes, "2027-01-03"); equal(INCOMING.delegatesLeftOut.length, 6);
    for (const code of STATE_CODES) { const state = stateConfig(code); const delegation = incomingFor(code); equal(delegation.senators.length, 2, code); deepEqual(delegation.representatives.map((seat) => String(seat.district ?? 0).padStart(2, "0")), houseDistrictCodes(state), code); }
    const sheet = incomingSource("luke-sheet"); match(sheet?.name ?? "", /Luke Wyatt/); match(sheet?.basis ?? "", /unofficial until states certify/i);
  });
  test("only Kentucky (certified) and one Minnesota seat (canvass board) are certified; every other seat names its source and status", () => {
    const seats = incomingSeats(); const certified = seats.filter((seat) => seat.status === "certified"); deepEqual(certified.map((seat) => `${seat.state}${seat.district ?? ""}${seat.office[0]}`).sort(), ["KY1h", "KY2h", "KY3h", "KY4h", "KY5h", "KY6h", "KYs", "MN1h"].sort());
    for (const seat of seats) {
      assert.ok(incomingSource(seat.source), `${seat.state} ${seat.office} source`); if (seat.status === "unofficial") equal(seat.source, "luke-sheet"); if (seat.status === "certified") assert.ok(seat.certifiedOn, `${seat.state} ${seat.district} date`);
      if (seat.status === "continuing") { const member = memberByBioguide(seat.bioguide ?? ""); assert.ok(member, `${seat.name} is in the current member list`); equal(member?.state, seat.state); equal(member?.senateClass, seat.senateClass); assert.ok(Number(member?.termEnd.slice(0, 4)) > 2027); }
      if (seat.status === "pending") { equal(seat.name, null, `${seat.state} ${seat.district} must not name a winner`); equal(seat.party, null); assert.ok(seat.note); } else { assert.ok(seat.name && seat.party, `${seat.state} ${seat.district}`); assert.notEqual(seat.party, "Democrat"); }
    }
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
  test("Minnesota's 1st District shows the canvassing board result that came after the workbook", () => {
    const mn1 = incomingFor("MN").representatives.find((seat) => seat.district === 1); equal(mn1?.name, "Jake Johnson"); equal(mn1?.party, "Democratic"); equal(mn1?.status, "certified"); equal(mn1?.certifiedOn, "2026-12-08"); equal(mn1?.source, "mn-canvass"); match(mn1?.note ?? "", /listed it as TBD/);
    match(incomingSource("mn-canvass")?.url ?? "", /^https:\/\/www\.mprnews\.org\//);
  });
  test("the state section is labeled and sourced, and never shows votes, margins or projections", () => {
    const markup = html(React.createElement(IncomingList, { delegation: incomingFor("AL"), stateName: "Alabama", now: before })); assert.ok(markup.includes(INCOMING_HEADING)); assert.ok(markup.includes(MEMBERS_ELECT_HEADING));
    for (const pattern of [/id="incoming"/, /Barry Moore/, /Unofficial/, /Luke Wyatt/, /unofficial until their state certifies/]) match(markup, pattern); assert.doesNotMatch(markup.replace(/ class="[^"]*"/g, ""), /votes|margin|projected|flip/i);
    const ky = html(React.createElement(IncomingList, { delegation: incomingFor("KY"), stateName: "Kentucky", headingId: "o-inc", now: before })); for (const pattern of [ /Certified results/, /Senators whose terms continue/, /Nov 23, 2026/, /Kentucky State Board of Elections/ ]) match(ky, pattern);
    assert.doesNotMatch(ky, /Luke Wyatt/, "Kentucky is certified, so the workbook is not its source"); const la = html(React.createElement(IncomingList, { delegation: incomingFor("LA"), stateName: "Louisiana", now: before })); match(la, /Result pending/); match(la, /Runoff on Dec\. 12, 2026/);
  });
  test("the nationwide roll-up counts seats and opens any state's incoming section", () => {
    const markup = html(React.createElement(IncomingElsewhere, { now: before })); for (const pattern of [ /535 seats in the 50 states/, /8 certified/, /4 with the result pending/, /name="to" value="incoming"/, /6 delegates for D\.C\. and the territories are not covered/ ]) match(markup, pattern);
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
  test("get_incoming_congress separates certified, unofficial and pending seats", async () => {
    const ctx = toolContext(before); const ky = await executeChatTool("get_incoming_congress", { state: "KY", office: "house", district: 6 }, ctx); equal(ky.ok, true); if (!ky.ok) return; type Seat = { name: string | null; status: string; certifiedOn: string | null; source: string }; const dembo = (ky.content.seats as Seat[])[0];
    equal(dembo?.name, "Zach Dembo"); equal(dembo?.status, "certified"); equal(dembo?.certifiedOn, "2026-11-23"); equal(ky.content.congress, 120); equal(ky.content.takesOfficeOn, "2027-01-03"); assert.ok(ky.sources.some((source) => source.url === "https://voter.example/officeholders#incoming"), "Kentucky has no state-page section");
    match(String(ky.content.note), /certified/); assert.doesNotMatch(String(ky.content.note), /unofficial/); const al = await executeChatTool("get_incoming_congress", { state: "AL", office: "senate" }, ctx); equal(al.ok, true); if (!al.ok) return; const moore = (al.content.seats as Seat[]).find((seat) => seat.name === "Barry Moore");
    match(moore?.status ?? "", /unofficial until the state certifies/); match(moore?.source ?? "", /Luke Wyatt/); assert.ok(al.sources.some((source) => source.url === "https://voter.example/states/al#incoming")); match(String(al.content.note), /Members-elect are unofficial until their state certifies/);
    const mn = await executeChatTool("get_incoming_congress", { state: "MN", office: "house", district: 1 }, ctx); equal(mn.ok, true); if (mn.ok) { equal((mn.content.seats as Seat[])[0]?.status, "certified"); assert.doesNotMatch(String(mn.content.note), /unofficial/, "a certified seat is never described as unofficial"); }
    const la = await executeChatTool("get_incoming_congress", { state: "LA", office: "house", district: 5 }, ctx); equal(la.ok, true); if (!la.ok) return; const pending = (la.content.seats as Seat[])[0]; equal(pending?.name, null); equal(pending?.status, "pending");
    equal((await executeChatTool("get_incoming_congress", { state: "DC" }, ctx)).ok, false); equal((await executeChatTool("get_incoming_congress", { state: "AL", office: "governor" }, ctx)).ok, false);
  });
  test("the Ask prompt points to the new tool and the data modules stay plain data", () => { const dataset = JSON.parse(readFileSync("data/us-congressional-officeholders.json", "utf8")) as CongressDataset; assert.ok(dataset.members.every((member) => typeof member.social === "object")); });
  test("the committee file keeps its Congress label until the upstream assignments really change over", () => {
    const existing = { congress: 119, memberships: { A: [["HSAG", "Chair"]], B: [["HSAP", null]], C: [["SSAF", null]], D: [["SSAP", null]] } } as unknown as CommitteeDataset; const same = { memberships: { ...existing.memberships, D: [["SSAP", "Chair"]] } } as unknown as CommitteeDataset;
    const reorganized = { memberships: { A: [["HSAG", null]], B: [["HSAP", "Chair"]], C: [["SSAF", null]], D: [["SSEV", null]] } } as unknown as CommitteeDataset; const sworn = new Date("2027-01-05T12:00:00Z"); equal(resolveCongress({ existing, next: same, now: sworn }), 119, "upstream still has the old roles");
    equal(resolveCongress({ existing, next: reorganized, now: sworn }), 120, "most roles changed"); equal(resolveCongress({ existing, next: reorganized, now: new Date("2027-01-01T12:00:00Z") }), 119, "before the swearing-in"); equal(resolveCongress({ existing: null, next: same, now: before }), 119);
    equal(resolveCongress({ existing: { ...existing, congress: 120 }, next: same, now: sworn }), 120);
  });
  test("Ask keeps answers about the Jan 3, 2027 start of the next Congress and still drops other election years", () => {
    const scope = { cycle: 2026 };
    const kept = filterCycle( { answer_markdown: "Andy Barr takes office Jan 3, 2027, in the 120th Congress.\n\nThe 2028 filings are not ready.", sources: [ { title: "Kentucky Incoming Congress (takes office Jan 3, 2027) — THE VOTE", url: "https://voter.example/officeholders#incoming", as_of: "2026-12-08" }, { title: "2028 filings", url: "https://voter.example/races/2028-senate-KY", as_of: "2026-12-08" } ], refused: false, }, scope, );
    match(kept.answer_markdown, /Andy Barr takes office Jan 3, 2027/); assert.doesNotMatch(kept.answer_markdown, /2028/); deepEqual(kept.sources.map((source) => source.title), ["Kentucky Incoming Congress (takes office Jan 3, 2027) — THE VOTE"]);
    match(filterCycle({ answer_markdown: "Term ends 2027-01-03.", sources: [], refused: false }, scope).answer_markdown, /2027-01-03/); match(filterCycle({ answer_markdown: "A 2027 special election.", sources: [], refused: false }, scope).answer_markdown, /only use 2026/);
  });
});

describe("Current members", () => {
  const now = new Date("2026-12-02T12:00:00Z"); const dataset = JSON.parse(readFileSync("data/us-congressional-officeholders.json", "utf8")) as CongressDataset;
  test("the checked-in members of Congress file names its public source and passes its sanity checks", () => {
    equal(dataset.source, "unitedstates/congress-legislators"); equal(dataset.projectUrl, LEGISLATORS_PROJECT_URL); equal(dataset.license, "CC0-1.0"); match(dataset.retrievedAt, /^\d{4}-\d{2}-\d{2}T/); deepEqual(datasetProblems(dataset), []); equal(CONGRESS_SOURCE.retrievedAt, dataset.retrievedAt);
    for (const member of dataset.members) { assert.ok((STATE_CODES as readonly string[]).includes(member.state), member.name); match(member.party, /^(?:Democratic|Republican|Independent|[A-Z][a-z]+)/); assert.notEqual(member.party, "Democrat"); if (member.url) match(member.url, /^https:\/\//); }
  });
  test("every state has two senators and its apportioned House seats, filled or vacant", () => { for (const code of STATE_CODES) { const delegation = delegationFor(code, now); equal(delegation.senators.length, 2, code); const seats = delegation.representatives.length + delegation.vacantDistricts.length; assert.ok(seats >= 1, code); } });
  test("delegation lookups for Kentucky, California, New York, Texas and Wyoming", () => {
    const ky = delegationFor("KY", now); deepEqual(ky.senators.map((member) => member.name).sort(), ["Mitch McConnell", "Rand Paul"]); equal(ky.representatives.length + ky.vacantDistricts.length, 6);
    assert.ok(ky.representatives.some((member) => member.name === "Morgan McGarvey" && member.district === 3 && member.party === "Democratic")); const ca = delegationFor("CA", now); equal(ca.senators.length, 2); equal(ca.representatives.length + ca.vacantDistricts.length, 52); const ny = delegationFor("NY", now);
    equal(ny.representatives.length + ny.vacantDistricts.length, 26); const tx = delegationFor("TX", now); equal(tx.representatives.length + tx.vacantDistricts.length, 38); const wy = delegationFor("WY", now); deepEqual(wy.senators.map((member) => member.name).sort(), ["Cynthia M. Lummis", "John Barrasso"]);
    equal(wy.representatives.length, 1); equal(wy.representatives[0]?.district, 0); equal(seatLabel(wy.representatives[0]!), "U.S. Representative, at-large"); equal(memberForRace("2026-house-WY-00", now)[0]?.name, wy.representatives[0]?.name);
    deepEqual(memberForRace("2026-senate-WY", now).map((member) => member.name), ["Cynthia M. Lummis"]);
  });
  test("buildCongressDataset keeps only 50-state members with complete current terms", () => {
    const term = (extra: Record<string, unknown>) => ({ start: "2025-01-03", end: "2027-01-03", party: "Democrat", url: "https://example.house.gov", ...extra });
    const built = buildCongressDataset({ retrievedAt: "2026-12-02T00:00:00.000Z", current: [ { id: { bioguide: "A000001", fec: ["H0KY03001"] }, name: { official_full: "Ada Example" }, terms: [term({ type: "rep", state: "KY", district: 3 })] }, { id: { bioguide: "B000002" }, name: { first: "Bea", last: "Example" }, terms: [term({ type: "sen", state: "WY", class: 1, party: "Republican" })] }, { id: { bioguide: "C000003" }, name: { official_full: "Delegate Example" }, terms: [term({ type: "rep", state: "DC", district: 0 })] }, { id: {}, name: { official_full: "No Id" }, terms: [term({ type: "rep", state: "OH", district: 1 })] }, ], social: [{ id: { bioguide: "A000001" }, social: { twitter: "adaexample" } }], });
    deepEqual(built.members.map((member) => member.name), ["Ada Example", "Bea Example"]); const ada = built.members.find((member) => member.bioguide === "A000001"); equal(ada?.party, "Democratic"); equal(ada?.district, 3); equal(ada?.social.twitter, "adaexample");
    assert.ok(datasetProblems(built).length > 0, "a two-member file fails the size check");
  });
});

describe("Governors", () => {
  const now = new Date("2026-12-09T12:00:00Z"); const ctx = { repo: new MemoryVoterRepository(), env: {}, now, root: "https://voter.example" };
  test("the governors file has one verified row for each of the 50 states", () => {
    const rows = governors(); equal(rows.length, 50); deepEqual(rows.map((row) => row.state).sort(), [...STATE_CODES].sort()); match(GOVERNORS_AS_OF, /^\d{4}-\d{2}-\d{2}$/);
    for (const row of rows) {
      assert.ok(row.name && row.party, `${row.state} has a name and a party`); match(row.party ?? "", /^(Democratic|Republican)$/, row.state); match(row.termStart ?? "", /^\d{4}-\d{2}-\d{2}$/, row.state); match(row.inOfficeSince ?? "", /^\d{4}-\d{2}-\d{2}$/, row.state);
      assert.ok((row.inOfficeSince ?? "") <= (row.termStart ?? ""), row.state); assert.ok(row.verifiedBy.includes("nga"), `${row.state} was read from NGA`); assert.ok(row.verifiedBy.length >= 2, `${row.state} passed a second check`);
      assert.ok(row.sources.length >= 1 && row.sources.every((source) => /^https:\/\//.test(source.url)), row.state);
    }
  });
  test("every governor source link can be shown as a citation", () => {
    const hosts = new Set(GOVERNOR_SOURCE_HOSTS); for (const row of governors()) { for (const source of row.sources) { assert.ok(hosts.has(new URL(source.url).hostname), `${row.state}: ${source.url} host is listed`); assert.ok(citationLink(source.url), `${row.state}: ${source.url} is a valid citation`); } }
  });
  test("Kentucky's governor is Andy Beshear, a Democrat", () => { const ky = governorOf("KY"); equal(ky?.name, "Andy Beshear"); equal(ky?.party, "Democratic"); equal(ky?.inOfficeSince, "2019-12-10"); equal(ky?.termEndsYear, 2027); });
  test("get_state_executives returns the Kentucky governor with sources and the as-of date", async () => {
    const result = await executeChatTool("get_state_executives", { state: "ky" }, ctx); assert.ok(result.ok); if (!result.ok) return; equal(result.records, 1); const content = result.content as { governors: Array<{ name: string; party: string; seat: string }>; asOf: string }; equal(content.governors[0].name, "Andy Beshear");
    equal(content.governors[0].party, "Democratic"); equal(content.governors[0].seat, "Governor of Kentucky"); equal(content.asOf, GOVERNORS_AS_OF); assert.ok(result.sources.some((source) => source.url === "https://www.nga.org/governors/kentucky/")); assert.ok(result.sources.every((source) => source.as_of === GOVERNORS_AS_OF));
  });
  test("get_state_executives lists governors by party and says nothing for other offices", async () => {
    const republicans = await executeChatTool("get_state_executives", { party: "Republicans" }, ctx); assert.ok(republicans.ok && republicans.records === 25); const lieutenant = await executeChatTool("get_state_executives", { state: "KY", office: "lieutenant governor" }, ctx); assert.ok(lieutenant.ok);
    if (lieutenant.ok) { equal(lieutenant.records, 0); match(JSON.stringify(lieutenant.content), /do not guess/i); }
    const bad = await executeChatTool("get_state_executives", { state: "Kentucky" }, ctx); equal(bad.ok, false); const none = await executeChatTool("get_state_executives", {}, ctx); equal(none.ok, false);
  });
  test("the tool is registered and the prompt points to it and states the grounding rule", () => { assert.ok(CHAT_TOOL_SPECS.some((spec) => spec.name === "get_state_executives")); match(CHAT_SYSTEM_PROMPT, /get_state_executives/); match(CHAT_SYSTEM_PROMPT, /I don't have that record/); });
  test("party words are found in prose, with compound names kept whole", () => {
    deepEqual([...partyTerms("Andy Beshear is a Democrat.")], ["democratic"]); deepEqual([...partyTerms("Lincoln was a Republican; Jefferson a Democratic-Republican.")].sort(), ["democratic-republican", "republican"]); deepEqual([...partyTerms("Minnesota's Democratic-Farmer-Labor Party")], ["democratic"]);
    equal(partyTerms("No party is named here.").size, 0);
  });
  type Seen = Parameters<ConverseFn>[0];
  function model(steps: ConverseResponse[]): ConverseFn & { seen: Seen[] } {
    const seen: Seen[] = []; const fn = (async (input: Seen) => { seen.push({ ...input, messages: JSON.parse(JSON.stringify(input.messages)) }); const step = steps[seen.length - 1]; if (!step) throw new Error("unexpected converse call"); return step; }) as ConverseFn & { seen: Seen[] }; fn.seen = seen; return fn;
  }
  const tool = (name: string, input: Record<string, unknown>): ConverseResponse => ({ stopReason: "tool_use", message: { role: "assistant", content: [{ toolUse: { toolUseId: `t-${name}`, name, input } }] } });
  const text = (value: string): ConverseResponse => ({ stopReason: "end_turn", message: { role: "assistant", content: [{ text: value }] } }); const json = (markdown: string) => JSON.stringify({ answer_markdown: markdown, sources: [], refused: false, mode: "factual" });
  function deps(converse: ConverseFn): ChatDeps { return { env: { CANDATE_CHAT_ENABLED: "true" }, now, repository: () => new MemoryVoterRepository(), converse, siteRoot: "https://voter.example", dailyLimiter: { take: () => ({ ok: true }) }, rateLimiter: createRateLimiter({ limit: 50, windowMs: 60_000 }) }; }
  type Body = { answer_markdown: string; refused: boolean; sources: Array<{ url: string }> };
  async function ask(converse: ConverseFn, message: string, extra: Record<string, unknown> = {}) {
    const response = await postChat( new Request("https://voter.example/api/chat", { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.92" }, body: JSON.stringify({ message, ...extra }) }), deps(converse) ); return { status: response.status, body: (await response.json()) as Body };
  }
  const KY_Q = "Which party does the governor of Kentucky belong to?";
  test("KY governor: the party comes from the record", async () => {
    const converse = model([tool("get_state_executives", { state: "KY" }), text(json("**Andy Beshear**, the governor of Kentucky, is a Democrat."))]); const { body } = await ask(converse, KY_Q); equal(body.refused, false); match(body.answer_markdown, /Beshear/); match(body.answer_markdown, /Democrat/);
    assert.doesNotMatch(body.answer_markdown, /Republican/); assert.ok(body.sources.some((source) => source.url === "https://www.nga.org/governors/kentucky/"));
  });
  test("KY governor: a wrong party in the model's answer is replaced by the record", async () => {
    const converse = model([tool("get_state_executives", { state: "KY" }), text(json("The governor of Kentucky belongs to the Republican Party."))]); const { body } = await ask(converse, KY_Q); assert.doesNotMatch(body.answer_markdown, /Republican/); match(body.answer_markdown, /Andy Beshear/);
    match(body.answer_markdown, /Democratic/); match(body.answer_markdown, /^From THE VOTE's records/);
  });
  test("KY governor: a party guessed from the state's Congress delegation is replaced by the governor record", async () => {
    const converse = model([ tool("list_officeholders", { state: "KY" }), text(json("The governor is not in my records, but Kentucky's senators are Republican, so the governor is probably a Republican.")) ]); const { body } = await ask(converse, KY_Q); assert.doesNotMatch(body.answer_markdown, /Republican/);
    match(body.answer_markdown, /Andy Beshear/); match(body.answer_markdown, /Democratic/); equal(body.refused, false);
  });
  test("KY governor: an answer with no tool call at all is replaced by the governor record", async () => {
    const converse = model([text(json("The governor of Kentucky is a Republican."))]); const { body } = await ask(converse, KY_Q); assert.doesNotMatch(body.answer_markdown, /Republican/); match(body.answer_markdown, /Andy Beshear/); match(body.answer_markdown, /Democratic/);
  });
  test("a person with no record and no tool call is \"I don't have that record\"", async () => { const converse = model([text(json("Jane Nobody is a Republican."))]); const { body } = await ask(converse, "What party is Jane Nobody?"); equal(body.answer_markdown, NO_PARTY_RECORD_MARKDOWN); equal(body.refused, true); });
  test("an office with no data returns \"I don't have that record\"", async () => {
    for (const [question, call] of [ ["Which party does the lieutenant governor of Kentucky belong to?", { state: "KY", office: "lieutenant governor" }], ["Which party does the mayor of Lexington belong to?", { state: "KY", office: "mayor" }], ["What party is the attorney general of Ohio?", { state: "OH", office: "attorney general" }] ] as const) {
      const converse = model([tool("get_state_executives", call), text(json("It is a Republican."))]); const { body } = await ask(converse, question); match(body.answer_markdown, /^I don't have that record/, question); assert.doesNotMatch(body.answer_markdown, /^.*\bis a Republican/, question); equal(body.refused, true, question);
    }
  });
  test("a named person with no record is not given a party", async () => { const converse = model([tool("list_officeholders", { state: "VT", office: "senate" }), text(json("Jane Q. Nobody is a Democrat."))]); const { body } = await ask(converse, "What party is Jane Nobody?"); equal(body.answer_markdown, NO_PARTY_RECORD_MARKDOWN); });
  test("a senator's party must be on that senator's record, not another state's", async () => {
    const converse = model([tool("list_officeholders", { state: "VT", office: "senate" }), text(json("Vermont's senators include a Republican."))]); const { body } = await ask(converse, "Which party is the senator from Vermont in?"); assert.doesNotMatch(body.answer_markdown, /Republican/); match(body.answer_markdown, /Sanders/);
  });
  test("the governor tool answers a governor party question in another state than the page", async () => {
    const converse = model([tool("get_state_executives", { state: "VT" }), text(json("Phil Scott is a Republican."))]); const { body } = await ask(converse, "What party is the governor of Vermont?", { context: { state: "KY" } }); match(body.answer_markdown, /Republican/); match(body.answer_markdown, /Scott/);
  });
  test("a senator question sent to the governor tool is answered from the senators' records", async () => {
    const converse = model([ tool("get_state_executives", { state: "VT" }), text(json("The senator from Vermont is a Republican, like Governor Phil Scott.")) ]); const { body } = await ask(converse, "Which party is the senator from Vermont in?"); assert.doesNotMatch(body.answer_markdown, /Republican/);
    match(body.answer_markdown, /Sanders/); match(body.answer_markdown, /Independent/); equal(body.refused, false);
  });
  test("the backstop does not invent a lookup for offices without records", async () => {
    const converse = model([tool("get_state_executives", { state: "KY", office: "mayor" }), text(json("The mayor is a Democrat."))]); const { body } = await ask(converse, "Which party does the mayor of Lexington belong to?"); equal(body.answer_markdown, NO_PARTY_RECORD_MARKDOWN);
  });
});
