import { type ChatSource } from "./types";
import { assignmentsFor, COMMITTEE_SOURCE } from "../congress/committees";
import { INCOMING, INCOMING_HEADING, INCOMING_SOURCES, MEMBERS_ELECT_HEADING, incomingFor, incomingPhase, incomingSeatLabel, incomingSource, incomingStatusLabel } from "../congress/incoming";
import { CONGRESS_SOURCE, delegationFor, seatLabel } from "../congress/officeholders";
import { socialLinks } from "../congress/social";
import { LOCAL_CATEGORIES, localOffices } from "../local/offices";
import { DIRECTORY_AS_OF, DIRECTORY_CENSUS_URL, GOVERNMENT_TYPES, countyBoard, countyGovernment, governmentSummary, governmentType, governmentsHref, loadGovernments, searchGovernments } from "../local/governments";
import { KY_BALLOT_CHECKED, kyBallot, type KyFinance } from "../site/ky-ballot";
import { generalResult, KY_ELECTION_CALENDAR, KY_FEDERAL_RACES, primaryResults } from "../site/certified-results";
import { winnerName } from "../tv/results-gate";
import { ELECTION_OFFICE_SOURCE, isStateCode, stateConfig } from "../states";
import { stateFromRaceId } from "./entities";
import { MAX_SOURCES, type ToolContext, type ToolOutput, ok, toolError, integer, pageSource, readState, readLimit } from "./tool-result";

const GOV_DEFAULT = 8;

const GOV_MAX = 10;

function fiftyState(input: Record<string, unknown>, ctx: ToolContext): { ok: true; value: ReturnType<typeof stateConfig> } | { ok: false; message: string } {
  const requested = readState(input.state);
  if (!requested.ok) return requested;
  const code = ctx.state ?? requested.value ?? (ctx.raceId ? stateFromRaceId(ctx.raceId) : null);
  if (!code) return { ok: false, message: "Pass a state: a two-letter postal code." };
  if (!isStateCode(code)) return { ok: false, message: "THE VOTE covers the 50 states. Pass one of their postal codes." };
  return { ok: true, value: stateConfig(code) };
}

function sectionPath(state: { code: string; slug: string }, section: "delegation" | "incoming"): string {
  return state.code === "KY" ? `/officeholders#${section === "incoming" ? "incoming" : "o-s"}` : `/states/${state.slug}#${section}`;
}

function congressionalScope(input: Record<string, unknown>, ctx: ToolContext) {
  const state = fiftyState(input, ctx);
  if (!state.ok) return state;
  const { office } = input;
  if (office != null && office !== "senate" && office !== "house") return { ok: false as const, message: "office must be senate or house" };
  const parsed = integer(input.district, "district", 0, 60);
  if (!parsed.ok) return parsed;
  const district = parsed.value;
  const matches = (seat: { office: string; district?: number | null }) =>
    (!office || seat.office === office) && (district == null || (seat.office === "house" && (seat.district ?? 0) === district));
  return { ...state, office, district, matches };
}

export async function listOfficeholders(input: Record<string, unknown>, ctx: ToolContext): Promise<ToolOutput> {
  const state = congressionalScope(input, ctx);
  if (!state.ok) return toolError(state.message);
  const { office, district } = state;
  const delegation = delegationFor(state.value.code, ctx.now);
  const members = [...delegation.senators, ...delegation.representatives].filter(state.matches)
    .map((member) => ({
      name: member.name,
      seat: seatLabel(member),
      office: member.office,
      district: member.district,
      party: member.party,
      termStart: member.termStart,
      termEnd: member.termEnd,
      url: member.url,
      socialMedia: socialLinks(member.social).map((link) => ({ network: link.network, handle: link.handle, url: link.href })),
      committees: assignmentsFor(member.bioguide).map((item) => ({
        committee: item.committee,
        subcommittee: item.subcommittee,
        role: item.role,
        chamber: item.chamber,
      })),
    }));
  const asOf = CONGRESS_SOURCE.retrievedAt;
  const sources: ChatSource[] = [
    { title: `${state.value.name} in Congress — THE VOTE`, url: `${ctx.root}${sectionPath(state.value, "delegation")}`, as_of: asOf },
    { title: `Members of Congress — ${CONGRESS_SOURCE.name}`, url: CONGRESS_SOURCE.href, as_of: asOf },
    { title: `Committee assignments (${COMMITTEE_SOURCE.congress}th Congress) — ${COMMITTEE_SOURCE.name}`, url: COMMITTEE_SOURCE.dataUrl, as_of: COMMITTEE_SOURCE.retrievedAt },
  ];
  return ok(
    members.length,
    sources,
    members.map((member) => `${member.name} — ${member.seat}, ${member.party}`),
    {
      state: state.value.code,
      stateName: state.value.name,
      members,
      vacantHouseDistricts: office === "senate" ? [] : delegation.vacantDistricts.filter((code) => district == null || Number(code) === district),
      retrievedAt: asOf,
      committeesNote: `Committee roles are ${COMMITTEE_SOURCE.congress}th Congress assignments as of ${COMMITTEE_SOURCE.retrievedAt.slice(0, 10)}. The ${INCOMING.congress}th Congress sets its own after Jan. 3, 2027.`,
      sources,
    },
  );
}

function incomingNote(statuses: string[]): string {
  const parts: string[] = [];
  if (statuses.includes("certified")) parts.push("Seats marked certified have a result certified by the state, named in each seat's source.");
  if (statuses.some((status) => status.startsWith("member-elect"))) parts.push("Members-elect are unofficial until their state certifies.");
  if (statuses.includes("continuing")) parts.push("Continuing senators' terms run past Jan. 3, 2027.");
  if (statuses.includes("pending")) parts.push("Seats with the result pending have no named winner.");
  parts.push("Nothing here is a projection.");
  return parts.join(" ");
}

export async function getIncomingCongress(input: Record<string, unknown>, ctx: ToolContext): Promise<ToolOutput> {
  const state = congressionalScope(input, ctx);
  if (!state.ok) return toolError(state.message);
  const incoming = incomingFor(state.value.code);
  const phase = incomingPhase(ctx.now);
  const seats = [...incoming.senators, ...incoming.representatives].filter(state.matches)
    .map((seat) => ({
      seat: incomingSeatLabel(seat),
      office: seat.office,
      district: seat.district,
      name: seat.name,
      party: seat.party,
      status: seat.status === "unofficial" ? "member-elect, unofficial until the state certifies" : seat.status,
      statusLabel: incomingStatusLabel(seat),
      certifiedOn: seat.certifiedOn ?? null,
      note: seat.note,
      source: incomingSource(seat.source)?.name ?? seat.source,
    }));
  const used = [...new Set(seats.map((seat) => seat.source))];
  const sources: ChatSource[] = [
    { title: `${state.value.name} ${INCOMING_HEADING} — THE VOTE`, url: `${ctx.root}${sectionPath(state.value, "incoming")}`, as_of: INCOMING.asOf },
    ...used.flatMap((name) => {
      const source = INCOMING_SOURCES.find((item) => item.name === name);
      return source ? [{ title: source.name, url: source.url ?? `${ctx.root}/officeholders`, as_of: INCOMING.asOf }] : [];
    }),
  ];
  return ok(
    seats.length,
    sources,
    seats.map((seat) => `${seat.name ?? "Result pending"} — ${seat.seat}${seat.party ? `, ${seat.party}` : ""} (${seat.statusLabel})`),
    {
      state: state.value.code,
      stateName: state.value.name,
      congress: INCOMING.congress,
      takesOfficeOn: INCOMING.convenes,
      phase: phase.phase,
      group: MEMBERS_ELECT_HEADING,
      seats,
      note: incomingNote(seats.map((seat) => seat.status)),
      asOf: INCOMING.asOf,
      sources,
    },
  );
}

export async function getLocalOffices(input: Record<string, unknown>, ctx: ToolContext): Promise<ToolOutput> {
  const state = fiftyState(input, ctx);
  if (!state.ok) return toolError(state.message);
  const category = input.category == null ? null : LOCAL_CATEGORIES.find((item) => item.id === input.category)?.id;
  if (category === undefined) return toolError(`category must be one of ${LOCAL_CATEGORIES.map((item) => item.id).join(", ")}`);
  const taxonomy = localOffices(state.value.code);
  const offices = (taxonomy?.offices ?? []) .filter((office) => !category || office.category === category)
    .map((office) => ({ category: office.category, name: office.name, note: office.note, onlyCounty: office.onlyCounty }));
  const sources: ChatSource[] = [
    { title: `${state.value.name} local offices — THE VOTE`, url: `${ctx.root}/states/${state.value.slug}#local`, as_of: "unknown" },
    { title: state.value.electionOffice.label, url: state.value.electionOffice.href, as_of: ELECTION_OFFICE_SOURCE.retrievedAt },
  ];
  return ok(
    offices.length,
    sources,
    offices.slice(0, 12).map((office) => `${office.name} (${office.category})`),
    {
      state: state.value.code,
      stateName: state.value.name,
      offices,
      inventory: "Elected Offices by State",
      countyBallots: "Not in the records yet.",
      electionOffice: state.value.electionOffice,
      sources,
    },
  );
}

export async function getLocalGovernments(input: Record<string, unknown>, ctx: ToolContext): Promise<ToolOutput> {
  const state = fiftyState(input, ctx);
  if (!state.ok) return toolError(state.message);
  const type = input.type == null ? "" : governmentType(typeof input.type === "string" ? input.type : "");
  if (type === null) return toolError(`type must be one of ${GOVERNMENT_TYPES.map((item) => item.id).join(", ")}`);
  const name = input.name == null ? "" : typeof input.name === "string" ? input.name.replace(/\s+/g, " ").trim() : null;
  if (name === null || name.length > 80) return toolError("name must be text of at most 80 characters");
  const limit = readLimit(input.limit, GOV_DEFAULT, GOV_MAX);
  if (!limit.ok) return toolError(limit.message);
  const loading = loadGovernments(state.value.code);
  const summary = governmentSummary(state.value.code);
  if (!loading || !summary) return toolError("The local government directory has no records for this state.");
  const directory = await loading;
  const requested = input.county == null ? "" : typeof input.county === "string" ? input.county.replace(/\s+/g, " ").trim() : null;
  if (requested === null || requested.length > 80) return toolError("county must be text of at most 80 characters");
  const wanted = requested.toLowerCase().replace(/[’']/g, "'");
  const county = requested
    ? (directory.file.counties.find((item) => item.toLowerCase() === wanted) ??
      directory.file.counties.find((item) => item.toLowerCase().replace(/ (county|parish|borough|census area|municipality)$/, "") === wanted.replace(/ (county|parish|borough|census area|municipality)$/, "")) ??
      null)
    : "";
  if (requested && county === null) {
    return toolError(`No county named "${requested}" in ${state.value.name}. Counties: ${directory.file.counties.slice(0, 12).join(", ")}${directory.file.counties.length > 12 ? ", …" : ""}.`);
  }
  const found = searchGovernments(directory, { q: name, county: county ?? "", type, pageSize: limit.value });
  const board = county ? countyBoard(directory, county) : null;
  const body = county ? countyGovernment(directory, county)?.body ?? null : null;
  const pageUrl = `${ctx.root}${governmentsHref(state.value.code, { q: name, county: county ?? "", type })}`;
  const sources: ChatSource[] = [
    { title: `${state.value.name} local governments — THE VOTE`, url: pageUrl, as_of: DIRECTORY_AS_OF },
    { title: "U.S. Census Bureau, Government Units Listing", url: DIRECTORY_CENSUS_URL, as_of: DIRECTORY_AS_OF },
  ];
  if (board) sources.push({ title: "WhoGoverns county government open data", url: "https://whogoverns.org/data", as_of: "unknown" });
  return ok(
    found.total,
    sources,
    found.items.slice(0, 6).map((item) => `${item.name} (${item.kind})`),
    {
      state: state.value.code,
      stateName: state.value.name,
      asOf: DIRECTORY_AS_OF,
      stateTotals: Object.fromEntries(summary.byType.map((item) => [item.id, item.count])),
      filters: { county: county || null, type: type || null, name: name || null },
      matches: found.total,
      shown: found.items.length,
      truncated: found.total > found.items.length,
      governments: found.items.map((item) => ({
        name: item.name,
        type: item.type,
        kind: item.kind,
        county: item.county,
        website: item.website,
        governingBody: item.body,
        dormant: item.dormant,
        partOf: item.parent,
        councilOffices: item.council ? item.council.groups.map((group) => (group.seats > 1 ? `${group.title} x${group.seats}` : group.title)) : null,
      })),
      countyBoard: county ? { county, governingBody: body, offices: board?.offices ?? null } : null,
      note: "A blank means the source did not report it. Office titles only; the records do not name the people who hold them.",
      sources,
    },
  );
}

export async function getKentuckyBallot(input: Record<string, unknown>, ctx: ToolContext): Promise<ToolOutput> {
  const name = typeof input.name === "string" ? input.name.trim().toLowerCase() : "";
  if (name && (name.length < 2 || name.length > 80)) return toolError("name must be 2 to 80 characters");
  const requested = typeof input.raceId === "string" ? input.raceId : null;
  const kentuckyRaces: readonly string[] = KY_FEDERAL_RACES;
  if (requested && !kentuckyRaces.includes(requested)) {
    return toolError("raceId must be 2026-senate-KY or 2026-house-KY-01 to 2026-house-KY-06.");
  }
  const pageRace = ctx.raceId && kentuckyRaces.includes(ctx.raceId) ? ctx.raceId : null;
  const raceIds = requested ? [requested] : name ? [...kentuckyRaces] : pageRace ? [pageRace] : [];
  if (raceIds.length === 0) return toolError("Pass a Kentucky raceId or a candidate name.");
  const state = stateConfig("KY");
  const certification = KY_ELECTION_CALENDAR.find((item) => /certif/i.test(item.label))?.date ?? null;
  const races = raceIds.flatMap((raceId) => {
    const ballot = kyBallot(raceId);
    if (!ballot) return [];
    const people = ballot.people.filter((person) => !name || person.name.toLowerCase().includes(name));
    if (people.length === 0) return [];
    const general = generalResult(raceId);
    const winner = winnerName(raceId);
    return [{
      raceId,
      title: raceId.includes("senate") ? "U.S. Senate, Kentucky" : `U.S. House, Kentucky District ${Number(raceId.slice(-2))}`,
      people: people.map((person) => ({
        name: person.name,
        party: person.party,
        role: person.role,
        holdsOffice: person.holdsOffice,
        money: person.finance ? ballotMoney(person.finance) : null,
      })),
      primaries: primaryResults(raceId).flatMap((result) => {
        const won = result.candidates.find((candidate) => candidate.winner);
        return won ? [{ party: result.party, winner: won.name, certified: result.certificationDate }] : [];
      }),
      general: winner
        ? { status: "won", winner, certified: general?.status === "certified" ? general.certificationDate : null }
        : general?.status === "pending"
          ? { status: "not certified yet", certificationDue: general.scheduledCertificationDate }
          : { status: "not certified yet", certificationDue: certification },
    }];
  });
  const sources: ChatSource[] = [
    ...races.map((race) => pageSource(race.title, `${ctx.root}/races/${race.raceId}`, KY_BALLOT_CHECKED)),
    ...races.flatMap((race) => race.people.flatMap((person) => {
      const money = person.money;
      return money ? [pageSource(`${money.source} — ${person.name}`, money.sourceUrl, money.through)] : [];
    })),
    { title: state.results.official.label, url: state.results.official.href, as_of: certification ?? KY_BALLOT_CHECKED },
  ];
  return ok(
    races.reduce((total, race) => total + race.people.length, 0),
    sources,
    races.flatMap((race) => race.people.map((person) => `${person.name} (${person.party}) — ${race.title}`)),
    { races, ballotChecked: KY_BALLOT_CHECKED, officialResults: state.results.official.href, sources: sources.slice(0, MAX_SOURCES) },
  );
}

function ballotMoney(finance: KyFinance) {
  return {
    raised: finance.receipts,
    spent: finance.disbursements,
    cashOnHand: finance.cash,
    debts: finance.debts,
    through: finance.coverageEnd,
    report: finance.report,
    source: finance.sourceLabel,
    sourceUrl: finance.sourceUrl,
  };
}
