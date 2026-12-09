import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  buildCommitteeDataset,
  committeeProblems,
  congressNumber,
  normalizeRole,
  resolveCongress,
  serializeCommitteeDataset,
  type CommitteeDataset,
} from "../src/lib/congress/committee-build";
import { assignmentLabel, assignmentsFor, COMMITTEE_SOURCE } from "../src/lib/congress/committees";
import {
  INCOMING,
  INCOMING_HEADING,
  MEMBERS_ELECT_HEADING,
  incomingCounts,
  incomingFor,
  incomingHandoverMessage,
  incomingPhase,
  incomingSeats,
  incomingSource,
  type IncomingSeat,
} from "../src/lib/congress/incoming";
import { buildCongressDataset, type CongressDataset, type CongressMember } from "../src/lib/congress/legislators";
import { allMembers, memberByBioguide } from "../src/lib/congress/officeholders";
import { socialLabel, socialLinks } from "../src/lib/congress/social";
import { CommitteeRoles, IncomingElsewhere, IncomingList, SocialLinks } from "../src/components/tv/Congress";
import { polishChatAnswer } from "../src/lib/chat/polish";
import { executeChatTool } from "../src/lib/chat/tools";
import { MemoryVoterRepository } from "../src/lib/data/memory-repository";
import { generalResult, certifiedWinner } from "../src/lib/site/certified-results";
import { houseDistrictCodes, stateConfig, STATE_CODES } from "../src/lib/states";

// The repo compiles JSX in the classic runtime under tsx, so components that do not import React need it in scope.
(globalThis as { React?: typeof React }).React = React;

const before = new Date("2026-12-09T12:00:00Z");
const after = new Date("2027-01-05T12:00:00Z");
const html = (node: React.ReactElement) => renderToStaticMarkup(node);

// ---- social media -------------------------------------------------------------------------------

test("official accounts become labeled links in a fixed order and unsafe handles are dropped", () => {
  const links = socialLinks({ twitter: "SenTuberville", facebook: "SenatorTuberville", youtube: "tuberville", youtubeId: "UCuknj4PGn91gHDNAfboZEgQ", instagram: "sentuberville" });
  assert.deepEqual(links.map((link) => link.network), ["X", "Facebook", "YouTube", "Instagram"]);
  assert.equal(links[0]?.href, "https://x.com/SenTuberville");
  assert.equal(links[1]?.href, "https://www.facebook.com/SenatorTuberville");
  assert.equal(links[2]?.href, "https://www.youtube.com/channel/UCuknj4PGn91gHDNAfboZEgQ");
  assert.equal(links[3]?.href, "https://www.instagram.com/sentuberville/");
  assert.equal(socialLabel("Tommy Tuberville", links[0]!), "Tommy Tuberville on X, @SenTuberville");
  assert.equal(socialLinks({ youtube: "CongressmanWomack" })[0]?.href, "https://www.youtube.com/user/CongressmanWomack");
  assert.deepEqual(socialLinks({}), []);
  assert.deepEqual(socialLinks(undefined), []);
  assert.deepEqual(socialLinks({ twitter: "bad/handle?x=1", facebook: "a b", instagram: "../etc", youtube: "x/y" }), []);
});

test("the sync keeps X, Facebook, YouTube name and channel id, and Instagram from legislators-social-media", () => {
  const dataset = buildCongressDataset({
    current: [{ id: { bioguide: "X000001" }, name: { official_full: "Sample Member" }, terms: [{ type: "rep", start: "2025-01-03", end: "2027-01-03", state: "KY", district: 1, party: "Republican" }] }],
    social: [{ id: { bioguide: "X000001" }, social: { twitter: "RepSample", facebook: "RepSample", youtube: "samplechannel", youtube_id: "UCuknj4PGn91gHDNAfboZEgQ", instagram: "repsample", mastodon: "ignored" } }],
    retrievedAt: "2026-12-08T00:00:00.000Z",
  });
  assert.deepEqual(dataset.members[0]?.social, { twitter: "RepSample", facebook: "RepSample", youtube: "samplechannel", youtubeId: "UCuknj4PGn91gHDNAfboZEgQ", instagram: "repsample" });
});

test("the checked-in members file carries official accounts for nearly every member and they all link safely", () => {
  const members = allMembers();
  const withLinks = members.filter((member) => socialLinks(member.social).length > 0);
  assert.ok(withLinks.length >= 500, `${withLinks.length} of ${members.length}`);
  assert.ok(members.some((member) => member.social.instagram));
  for (const member of members) {
    const handles = Object.values(member.social).length;
    // Every stored handle either links or is a name the dataset keeps beside a channel id.
    assert.ok(socialLinks(member.social).length > 0 || handles === 0, `${member.name} has handles that do not link`);
    for (const link of socialLinks(member.social)) assert.match(link.href, /^https:\/\/(x\.com|www\.facebook\.com|www\.youtube\.com|www\.instagram\.com)\//);
  }
});

test("social links render with accessible names, a 44px class and no empty list", () => {
  const markup = html(React.createElement(SocialLinks, { name: "Tommy Tuberville", social: { twitter: "SenTuberville", instagram: "sentuberville" } }));
  assert.match(markup, /aria-label="Official social media accounts for Tommy Tuberville"/);
  assert.match(markup, /class="soc-l"/);
  assert.match(markup, /Tommy Tuberville on X, @SenTuberville/);
  assert.match(markup, /Tommy Tuberville on Instagram, @sentuberville/);
  assert.match(markup, /rel="noopener noreferrer"/);
  assert.match(markup, /opens in new tab/);
  assert.equal(html(React.createElement(SocialLinks, { name: "Nobody", social: {} })), "");
  const css = readFileSync("src/app/globals.css", "utf8");
  assert.match(css, /\.soc-l \{[^}]*min-height: 44px/);
  assert.match(css, /\.cm summary \{[^}]*min-height: 44px/);
});

/** A current member who chairs a full committee in the checked-in file, so tests do not depend on one person keeping a chair. */
function aChair(): { bioguide: string; member: CongressMember } {
  const file = JSON.parse(readFileSync("data/congressional-committees.json", "utf8")) as CommitteeDataset;
  for (const [bioguide, list] of Object.entries(file.memberships)) {
    const member = memberByBioguide(bioguide);
    if (member && list.some(([, role]) => role === "Chair")) return { bioguide, member };
  }
  throw new Error("no chair in the committee file");
}

// ---- committees -----------------------------------------------------------------------------------

test("committee titles become plain roles", () => {
  assert.equal(normalizeRole("Chairman"), "Chair");
  assert.equal(normalizeRole("Chairwoman"), "Chair");
  assert.equal(normalizeRole("Chair"), "Chair");
  assert.equal(normalizeRole("Vice Chairman"), "Vice Chair");
  assert.equal(normalizeRole("Vice Chairwoman"), "Vice Chair");
  assert.equal(normalizeRole("Cochairman"), "Co-chair");
  assert.equal(normalizeRole("Ranking Member"), "Ranking Member");
  assert.equal(normalizeRole("Ex Officio"), "Ex Officio");
  assert.equal(normalizeRole(undefined), null);
  assert.equal(normalizeRole("Something else"), null);
  assert.equal(congressNumber(new Date("2026-12-08T00:00:00Z")), 119);
  assert.equal(congressNumber(new Date("2027-01-01T12:00:00Z")), 119, "not yet sworn in");
  assert.equal(congressNumber(new Date("2027-01-03T16:59:00Z")), 119);
  assert.equal(congressNumber(new Date("2027-01-03T17:00:00Z")), 120);
  assert.equal(congressNumber(new Date("2027-01-05T00:00:00Z")), 120);
  assert.equal(congressNumber(new Date("2029-01-04T00:00:00Z")), 121);
});

test("the committee builder joins subcommittees to their parents and drops people it does not list", () => {
  const dataset = buildCommitteeDataset({
    committees: [
      { type: "house", name: "House Committee on Agriculture", url: "http://agriculture.house.gov/", thomas_id: "HSAG", subcommittees: [{ name: "Forestry and Horticulture", thomas_id: "15" }, { name: "Broken" }] },
      { type: "senate", name: "Senate Committee on Agriculture", thomas_id: "SSAF", subcommittees: [] },
      { type: "nope", name: "Ignored", thomas_id: "XX" },
    ],
    membership: {
      HSAG: [{ bioguide: "A1", title: "Chairman" }, { bioguide: "DELEGATE", title: "Member" }],
      HSAG15: [{ bioguide: "A1" }, { bioguide: "B2", title: "Ranking Member" }],
      SSAF: [{ bioguide: "B2", title: "Vice Chairwoman" }],
      UNKNOWN: [{ bioguide: "A1" }],
    },
    members: [{ bioguide: "A1" }, { bioguide: "B2" }],
    congress: 119,
    retrievedAt: "2026-12-08T00:00:00.000Z",
  });
  assert.deepEqual(dataset.committees.map((committee) => committee.id), ["HSAG", "SSAF"]);
  assert.equal(dataset.committees[0]?.url, "https://agriculture.house.gov/");
  assert.deepEqual(dataset.committees[0]?.subcommittees, [{ id: "HSAG15", name: "Forestry and Horticulture" }]);
  assert.deepEqual(dataset.memberships, { A1: [["HSAG", "Chair"], ["HSAG15", null]], B2: [["SSAF", "Vice Chair"], ["HSAG15", "Ranking Member"]] });
  assert.ok(committeeProblems(dataset).length > 0, "too small to be a real sync");
  assert.deepEqual(JSON.parse(serializeCommitteeDataset(dataset)), dataset);
});

test("the checked-in committee file cites its source and Congress, and every id resolves", () => {
  const file = JSON.parse(readFileSync("data/congressional-committees.json", "utf8")) as CommitteeDataset;
  assert.deepEqual(committeeProblems(file), []);
  assert.equal(file.source, "unitedstates/congress-legislators");
  assert.equal(file.license, "CC0-1.0");
  assert.match(file.sourceUrl, /committees-current\.json$/);
  assert.match(file.membershipSourceUrl, /committee-membership-current\.json$/);
  assert.match(file.retrievedAt, /^\d{4}-\d{2}-\d{2}T/);
  assert.ok(Number.isInteger(file.congress) && file.congress >= 119);
  assert.equal(COMMITTEE_SOURCE.congress, file.congress);
  const roles = new Set(Object.values(file.memberships).flatMap((list) => list.map(([, role]) => role)));
  for (const role of roles) assert.ok(role === null || ["Chair", "Vice Chair", "Co-chair", "Ranking Member", "Ex Officio"].includes(role), String(role));
  assert.ok(roles.has("Chair") && roles.has("Ranking Member"));
  // Every member in the file is a current member of the 50 states.
  for (const bioguide of Object.keys(file.memberships)) assert.ok(memberByBioguide(bioguide), bioguide);
});

test("a member's roles read as plain sentences, full committees first", () => {
  const { bioguide } = aChair();
  const chair = assignmentsFor(bioguide);
  assert.ok(chair.length >= 1);
  assert.ok(chair.some((item) => item.role === "Chair"));
  const firstSub = chair.findIndex((item) => item.subcommittee);
  const lastFull = chair.map((item) => item.subcommittee).lastIndexOf(null);
  if (firstSub >= 0) assert.ok(lastFull < firstSub, "full committees come before subcommittees");
  const label = assignmentLabel({ id: "HSAG15", committee: "House Committee on Agriculture", subcommittee: "Forestry and Horticulture", chamber: "house", role: "Chair", url: null });
  assert.equal(label, "House Committee on Agriculture: Forestry and Horticulture Subcommittee (Chair)");
  assert.deepEqual(assignmentsFor("NOT-A-MEMBER"), []);
});

test("committee roles render leadership first and tuck the full list under a 44px summary", () => {
  const { bioguide, member } = aChair();
  const markup = html(React.createElement(CommitteeRoles, { bioguide, name: member.name }));
  assert.match(markup, new RegExp(`aria-label="Leadership roles for ${member.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"`));
  assert.match(markup, /<b>Chair<\/b>/);
  assert.match(markup, /<details>/);
  assert.match(markup, /Committees and subcommittees \(\d+\)/);
  assert.equal(html(React.createElement(CommitteeRoles, { bioguide: "NOT-A-MEMBER", name: "Nobody" })), "");
});

// ---- the incoming 120th Congress --------------------------------------------------------------------

test("the incoming data covers 100 Senate and 435 House seats in the 50 states and cites Luke's sheet", () => {
  const seats = incomingSeats();
  assert.equal(seats.length, 535);
  assert.equal(seats.filter((seat) => seat.office === "senate").length, 100);
  assert.equal(seats.filter((seat) => seat.office === "house").length, 435);
  assert.equal(INCOMING.congress, 120);
  assert.equal(INCOMING.convenes, "2027-01-03");
  assert.equal(INCOMING.delegatesLeftOut.length, 6);
  for (const code of STATE_CODES) {
    const state = stateConfig(code);
    const delegation = incomingFor(code);
    assert.equal(delegation.senators.length, 2, code);
    assert.deepEqual(delegation.representatives.map((seat) => String(seat.district ?? 0).padStart(2, "0")), houseDistrictCodes(state), code);
  }
  const sheet = incomingSource("luke-sheet");
  assert.match(sheet?.name ?? "", /Luke Wyatt/);
  assert.match(sheet?.basis ?? "", /unofficial until states certify/i);
});

test("only Kentucky (certified) and one Minnesota seat (canvass board) are certified; every other seat names its source and status", () => {
  const seats = incomingSeats();
  const certified = seats.filter((seat) => seat.status === "certified");
  assert.deepEqual(certified.map((seat) => `${seat.state}${seat.district ?? ""}${seat.office[0]}`).sort(), ["KY1h", "KY2h", "KY3h", "KY4h", "KY5h", "KY6h", "KYs", "MN1h"].sort());
  for (const seat of seats) {
    assert.ok(incomingSource(seat.source), `${seat.state} ${seat.office} source`);
    if (seat.status === "unofficial") assert.equal(seat.source, "luke-sheet");
    if (seat.status === "certified") assert.ok(seat.certifiedOn, `${seat.state} ${seat.district} date`);
    if (seat.status === "continuing") {
      const member = memberByBioguide(seat.bioguide ?? "");
      assert.ok(member, `${seat.name} is in the current member list`);
      assert.equal(member?.state, seat.state);
      assert.equal(member?.senateClass, seat.senateClass);
      assert.ok(Number(member?.termEnd.slice(0, 4)) > 2027);
    }
    if (seat.status === "pending") {
      assert.equal(seat.name, null, `${seat.state} ${seat.district} must not name a winner`);
      assert.equal(seat.party, null);
      assert.ok(seat.note);
    } else {
      assert.ok(seat.name && seat.party, `${seat.state} ${seat.district}`);
      assert.notEqual(seat.party, "Democrat");
    }
  }
});

test("Kentucky's seats come from data/ky-certified-results.json", () => {
  const ky = incomingFor("KY");
  assert.equal(ky.senators.filter((seat) => seat.status === "certified").length, 1);
  assert.equal(ky.representatives.length, 6);
  for (const seat of [...ky.senators, ...ky.representatives]) {
    if (seat.office === "senate" && seat.status === "continuing") {
      assert.equal(seat.name, "Rand Paul");
      continue;
    }
    const raceId = seat.office === "senate" ? "2026-senate-KY" : `2026-house-KY-${String(seat.district).padStart(2, "0")}`;
    const result = generalResult(raceId);
    assert.equal(result?.status, "certified");
    if (result?.status !== "certified") continue;
    const winner = certifiedWinner(result);
    assert.equal(seat.status, "certified");
    assert.equal(seat.source, "ky-sbe");
    assert.equal(seat.certifiedOn, result.certificationDate);
    assert.equal(seat.certifiedOn, "2026-11-23");
    assert.ok(winner?.name.includes((seat.name ?? "?").split(" ").at(-1) ?? "?"), `${seat.name} vs ${winner?.name}`);
  }
  assert.deepEqual(ky.representatives.map((seat) => seat.name), ["James Comer", "Brett Guthrie", "Morgan McGarvey", "Ed Gallrein", "Hal Rogers", "Zach Dembo"]);
  assert.equal(ky.senators.find((seat) => seat.status === "certified")?.name, "Andy Barr");
});

test("seats that are undecided stay pending: Louisiana 5 and 6 and the two Senate vacancies", () => {
  const pending = incomingSeats().filter((seat) => seat.status === "pending").map((seat) => `${seat.state}-${seat.office}-${seat.district ?? seat.senateClass}`).sort();
  assert.deepEqual(pending, ["LA-house-5", "LA-house-6", "MN-senate-1", "TN-senate-1"]);
  const la5 = incomingFor("LA").representatives.find((seat) => seat.district === 5);
  assert.match(la5?.note ?? "", /Runoff on Dec\. 12, 2026/);
  const counts = incomingCounts();
  assert.deepEqual(counts, { total: 535, certified: 8, unofficial: counts.unofficial, continuing: 63, pending: 4 });
  assert.equal(counts.certified + counts.unofficial + counts.continuing + counts.pending, 535);
});

test("Minnesota's 1st District shows the canvassing board result that came after the workbook", () => {
  const mn1 = incomingFor("MN").representatives.find((seat) => seat.district === 1);
  assert.equal(mn1?.name, "Jake Johnson");
  assert.equal(mn1?.party, "Democratic");
  assert.equal(mn1?.status, "certified");
  assert.equal(mn1?.certifiedOn, "2026-12-08");
  assert.equal(mn1?.source, "mn-canvass");
  assert.match(mn1?.note ?? "", /listed it as TBD/);
  assert.match(incomingSource("mn-canvass")?.url ?? "", /^https:\/\/www\.mprnews\.org\//);
});

test("the state section is labeled and sourced, and never shows votes, margins or projections", () => {
  const markup = html(React.createElement(IncomingList, { delegation: incomingFor("AL"), stateName: "Alabama", now: before }));
  assert.ok(markup.includes(INCOMING_HEADING));
  assert.ok(markup.includes(MEMBERS_ELECT_HEADING));
  assert.match(markup, /id="incoming"/);
  assert.match(markup, /Barry Moore/);
  assert.match(markup, /Unofficial/);
  assert.match(markup, /Luke Wyatt/);
  assert.match(markup, /unofficial until their state certifies/);
  assert.doesNotMatch(markup, /votes|margin|projected|flip/i);

  const ky = html(React.createElement(IncomingList, { delegation: incomingFor("KY"), stateName: "Kentucky", headingId: "o-inc", now: before }));
  assert.match(ky, /Certified results/);
  assert.match(ky, /Senators whose terms continue/);
  assert.match(ky, /Nov 23, 2026/);
  assert.match(ky, /Kentucky State Board of Elections/);
  assert.doesNotMatch(ky, /Luke Wyatt/, "Kentucky is certified, so the workbook is not its source");

  const la = html(React.createElement(IncomingList, { delegation: incomingFor("LA"), stateName: "Louisiana", now: before }));
  assert.match(la, /Result pending/);
  assert.match(la, /Runoff on Dec\. 12, 2026/);
});

test("the nationwide roll-up counts seats and opens any state's incoming section", () => {
  const markup = html(React.createElement(IncomingElsewhere, { now: before }));
  assert.match(markup, /535 seats in the 50 states/);
  assert.match(markup, /8 certified/);
  assert.match(markup, /4 with the result pending/);
  assert.match(markup, /name="to" value="incoming"/);
  assert.match(markup, /6 delegates for D\.C\. and the territories are not covered/);
});

test("the section hands over to the weekly sync after Jan 3, 2027", () => {
  assert.deepEqual(incomingPhase(before), { phase: "incoming" });
  // Right after Jan 3 the checked-in member list still has the old terms.
  const waiting = incomingPhase(after);
  assert.equal(waiting.phase, "sworn-in");
  assert.match(incomingHandoverMessage(allMembers(), after) ?? "", /stay until the next sync/);
  assert.match(html(React.createElement(IncomingList, { delegation: incomingFor("AL"), stateName: "Alabama", now: after })), /took office Jan 3, 2027/);
  // Once the sync brings the new terms, the section and roll-up go away.
  const synced: CongressMember[] = incomingSeats()
    .filter((seat: IncomingSeat) => seat.status !== "pending")
    .map((seat) => ({
      name: seat.name ?? "",
      bioguide: seat.bioguide ?? `NEW-${seat.state}-${seat.district ?? seat.senateClass}`,
      state: seat.state,
      office: seat.office,
      district: seat.district,
      senateClass: seat.senateClass,
      party: seat.party ?? "",
      termStart: "2027-01-03",
      termEnd: seat.office === "senate" ? "2033-01-03" : "2029-01-03",
      url: null,
      fecIds: [],
      social: {},
    }));
  const done = incomingPhase(after, synced);
  assert.equal(done.phase, "handed-over");
  assert.match(incomingHandoverMessage(synced, after) ?? "", /can be deleted/);
  assert.equal(incomingHandoverMessage(allMembers(), before), null);
});

test("the docs describe the Jan 3 handover and the sync script writes both data files", () => {
  const script = readFileSync("scripts/sync-congress-legislators.ts", "utf8");
  assert.match(script, /data\/congressional-committees\.json/);
  assert.match(script, /data\/us-congressional-officeholders\.json/);
  const docs = readFileSync("docs/incoming-congress.md", "utf8");
  assert.match(docs, /Jan(uary|\.)? 3, 2027/);
  assert.match(docs, /Luke Wyatt/);
  assert.match(docs, /unofficial/i);
});

// ---- pages and chat tools ---------------------------------------------------------------------------

test("the officeholders and state pages include social links, committees and the incoming section", () => {
  const officeholders = readFileSync("src/app/officeholders/page.tsx", "utf8");
  for (const piece of ["SocialLinks", "CommitteeRoles", "IncomingList", "IncomingElsewhere", "incomingFor"]) assert.ok(officeholders.includes(piece), piece);
  const state = readFileSync("src/app/states/[state]/page.tsx", "utf8");
  assert.ok(state.includes("IncomingList"));
  const federal = readFileSync("src/components/tv/Federal.tsx", "utf8");
  for (const piece of ["SocialLinks", "CommitteeRoles", "CommitteeSourceLine", "SocialSourceLine"]) assert.ok(federal.includes(piece), piece);
  const route = readFileSync("src/app/states/go/route.ts", "utf8");
  assert.match(route, /"incoming"/);
});

test("list_officeholders returns social accounts and committee roles with their as-of dates", async () => {
  const ctx = { repo: new MemoryVoterRepository(), env: {}, now: new Date("2026-12-02T12:00:00Z"), root: "https://voter.example" };
  const { member } = aChair();
  const result = await executeChatTool("list_officeholders", { state: member.state, office: member.office, ...(member.office === "house" ? { district: member.district ?? 0 } : {}) }, ctx);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  type Row = { name: string; socialMedia: { network: string; url: string }[]; committees: { committee: string; role: string | null }[] };
  const rows = result.content.members as Row[];
  const row = rows.find((item) => item.name === member.name);
  assert.ok(row, member.name);
  assert.ok(row.socialMedia.length === 0 || row.socialMedia.every((link) => link.url.startsWith("https://")));
  assert.ok(row.committees.some((item) => item.role === "Chair"));
  assert.match(String(result.content.committeesNote), new RegExp(`${COMMITTEE_SOURCE.congress}th Congress assignments as of 20\\d\\d-\\d\\d-\\d\\d`));
  assert.ok(result.sources.some((source) => /Committee assignments/.test(source.title) && source.as_of === COMMITTEE_SOURCE.retrievedAt));
});

test("get_incoming_congress separates certified, unofficial and pending seats", async () => {
  const ctx = { repo: new MemoryVoterRepository(), env: {}, now: before, root: "https://voter.example" };
  const ky = await executeChatTool("get_incoming_congress", { state: "KY", office: "house", district: 6 }, ctx);
  assert.equal(ky.ok, true);
  if (!ky.ok) return;
  type Seat = { name: string | null; status: string; certifiedOn: string | null; source: string };
  const dembo = (ky.content.seats as Seat[])[0];
  assert.equal(dembo?.name, "Zach Dembo");
  assert.equal(dembo?.status, "certified");
  assert.equal(dembo?.certifiedOn, "2026-11-23");
  assert.equal(ky.content.congress, 120);
  assert.equal(ky.content.takesOfficeOn, "2027-01-03");
  assert.ok(ky.sources.some((source) => source.url === "https://voter.example/officeholders#incoming"), "Kentucky has no state-page section");
  assert.match(String(ky.content.note), /certified/);
  assert.doesNotMatch(String(ky.content.note), /unofficial/);

  const al = await executeChatTool("get_incoming_congress", { state: "AL", office: "senate" }, ctx);
  assert.equal(al.ok, true);
  if (!al.ok) return;
  const moore = (al.content.seats as Seat[]).find((seat) => seat.name === "Barry Moore");
  assert.match(moore?.status ?? "", /unofficial until the state certifies/);
  assert.match(moore?.source ?? "", /Luke Wyatt/);

  assert.ok(al.sources.some((source) => source.url === "https://voter.example/states/al#incoming"));
  assert.match(String(al.content.note), /Members-elect are unofficial until their state certifies/);

  const mn = await executeChatTool("get_incoming_congress", { state: "MN", office: "house", district: 1 }, ctx);
  assert.equal(mn.ok, true);
  if (mn.ok) {
    assert.equal((mn.content.seats as Seat[])[0]?.status, "certified");
    assert.doesNotMatch(String(mn.content.note), /unofficial/, "a certified seat is never described as unofficial");
  }

  const la = await executeChatTool("get_incoming_congress", { state: "LA", office: "house", district: 5 }, ctx);
  assert.equal(la.ok, true);
  if (!la.ok) return;
  const pending = (la.content.seats as Seat[])[0];
  assert.equal(pending?.name, null);
  assert.equal(pending?.status, "pending");

  assert.equal((await executeChatTool("get_incoming_congress", { state: "DC" }, ctx)).ok, false);
  assert.equal((await executeChatTool("get_incoming_congress", { state: "AL", office: "governor" }, ctx)).ok, false);
});

test("the Ask prompt points to the new tool and the data modules stay plain data", () => {
  const prompt = readFileSync("src/lib/chat/prompt.ts", "utf8");
  assert.match(prompt, /get_incoming_congress/);
  const dataset = JSON.parse(readFileSync("data/us-congressional-officeholders.json", "utf8")) as CongressDataset;
  assert.ok(dataset.members.every((member) => typeof member.social === "object"));
});

test("the committee file keeps its Congress label until the upstream assignments really change over", () => {
  const existing = { congress: 119, memberships: { A: [["HSAG", "Chair"]], B: [["HSAP", null]], C: [["SSAF", null]], D: [["SSAP", null]] } } as unknown as CommitteeDataset;
  const same = { memberships: { ...existing.memberships, D: [["SSAP", "Chair"]] } } as unknown as CommitteeDataset;
  const reorganized = { memberships: { A: [["HSAG", null]], B: [["HSAP", "Chair"]], C: [["SSAF", null]], D: [["SSEV", null]] } } as unknown as CommitteeDataset;
  const sworn = new Date("2027-01-05T12:00:00Z");
  assert.equal(resolveCongress({ existing, next: same, now: sworn }), 119, "upstream still has the old roles");
  assert.equal(resolveCongress({ existing, next: reorganized, now: sworn }), 120, "most roles changed");
  assert.equal(resolveCongress({ existing, next: reorganized, now: new Date("2027-01-01T12:00:00Z") }), 119, "before the swearing-in");
  assert.equal(resolveCongress({ existing: null, next: same, now: before }), 119);
  assert.equal(resolveCongress({ existing: { ...existing, congress: 120 }, next: same, now: sworn }), 120);
});

test("Ask keeps answers about the Jan 3, 2027 start of the next Congress and still drops other election years", () => {
  const scope = { cycle: 2026 };
  const kept = polishChatAnswer(
    {
      answer_markdown: "Andy Barr takes office Jan 3, 2027, in the 120th Congress.\n\nThe 2028 filings are not ready.",
      sources: [
        { title: "Kentucky Incoming Congress (takes office Jan 3, 2027) — THE VOTE", url: "https://voter.example/officeholders#incoming", as_of: "2026-12-08" },
        { title: "2028 filings", url: "https://voter.example/races/2028-senate-KY", as_of: "2026-12-08" },
      ],
      refused: false,
    },
    "",
    scope,
  );
  assert.match(kept.answer_markdown, /Andy Barr takes office Jan 3, 2027/);
  assert.doesNotMatch(kept.answer_markdown, /2028/);
  assert.deepEqual(kept.sources.map((source) => source.title), ["Kentucky Incoming Congress (takes office Jan 3, 2027) — THE VOTE"]);
  assert.match(polishChatAnswer({ answer_markdown: "Term ends 2027-01-03.", sources: [], refused: false }, "", scope).answer_markdown, /2027-01-03/);
  assert.match(polishChatAnswer({ answer_markdown: "A 2027 special election.", sources: [], refused: false }, "", scope).answer_markdown, /only use 2026/);
});
