import type { CongressMember } from "./legislators";

/**
 * Committee and subcommittee roles for members of Congress, built from the public
 * unitedstates/congress-legislators committees-current.json and committee-membership-current.json
 * files (CC0). The files describe the Congress now in session; the 120th Congress sets its own
 * assignments after it convenes on Jan. 3, 2027.
 */

export const COMMITTEES_URL = "https://unitedstates.github.io/congress-legislators/committees-current.json";
export const COMMITTEE_MEMBERSHIP_URL = "https://unitedstates.github.io/congress-legislators/committee-membership-current.json";

export type CommitteeChamber = "house" | "senate" | "joint";
export type CommitteeRole = "Chair" | "Vice Chair" | "Co-chair" | "Ranking Member" | "Ex Officio";

export type Committee = {
  /** Thomas id, e.g. "HSAG" (House Agriculture). */
  id: string;
  chamber: CommitteeChamber;
  name: string;
  url: string | null;
  /** Subcommittee ids are the committee id plus two digits, e.g. "HSAG15". */
  subcommittees: { id: string; name: string }[];
};

/** One assignment: committee or subcommittee id and the member's role, if the dataset lists one. */
export type Assignment = [id: string, role: CommitteeRole | null];

export type CommitteeDataset = {
  source: string;
  sourceUrl: string;
  membershipSourceUrl: string;
  projectUrl: string;
  license: string;
  /** The Congress the assignments belong to. */
  congress: number;
  /** ISO time the sync script read the dataset. */
  retrievedAt: string;
  committees: Committee[];
  /** Assignments by member bioguide id, ordered full committees first, then subcommittees. */
  memberships: Record<string, Assignment[]>;
};

type RawCommittee = {
  type?: unknown;
  name?: unknown;
  url?: unknown;
  thomas_id?: unknown;
  subcommittees?: unknown;
};
type RawSubcommittee = { name?: unknown; thomas_id?: unknown };
type RawMember = { bioguide?: unknown; title?: unknown };

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

/** "Chairman" and "Chairwoman" become "Chair" so the label does not depend on the member's gender. */
export function normalizeRole(title: unknown): CommitteeRole | null {
  const raw = text(title)?.toLowerCase();
  if (!raw) return null;
  if (raw === "ranking member") return "Ranking Member";
  if (raw === "ex officio") return "Ex Officio";
  if (raw.startsWith("vice")) return "Vice Chair";
  if (raw.startsWith("co")) return "Co-chair";
  if (raw.startsWith("chair")) return "Chair";
  return null;
}

function httpsUrl(value: unknown): string | null {
  const raw = text(value);
  return raw && /^https?:\/\//i.test(raw) ? raw.replace(/^http:\/\//i, "https://") : null;
}

export function buildCommitteeDataset(input: {
  committees: unknown;
  membership: unknown;
  members: readonly Pick<CongressMember, "bioguide">[];
  congress: number;
  retrievedAt: string;
}): CommitteeDataset {
  const rawCommittees = Array.isArray(input.committees) ? (input.committees as RawCommittee[]) : [];
  const rawMembership = input.membership && typeof input.membership === "object" && !Array.isArray(input.membership) ? (input.membership as Record<string, unknown>) : {};
  const known = new Set(input.members.map((member) => member.bioguide));

  const committees: Committee[] = [];
  const names = new Map<string, string>();
  for (const row of rawCommittees) {
    const id = text(row.thomas_id);
    const name = text(row.name);
    const chamber = row.type === "house" || row.type === "senate" || row.type === "joint" ? row.type : null;
    if (!id || !name || !chamber) continue;
    const subs = Array.isArray(row.subcommittees) ? (row.subcommittees as RawSubcommittee[]) : [];
    const subcommittees = subs.flatMap((sub) => {
      const subId = text(sub.thomas_id);
      const subName = text(sub.name);
      return subId && subName ? [{ id: `${id}${subId}`, name: subName }] : [];
    });
    committees.push({ id, chamber, name, url: httpsUrl(row.url), subcommittees });
    names.set(id, name);
    for (const sub of subcommittees) names.set(sub.id, sub.name);
  }
  committees.sort((a, b) => a.chamber.localeCompare(b.chamber, "en") || a.name.localeCompare(b.name, "en"));

  const memberships: Record<string, Assignment[]> = {};
  for (const [id, rows] of Object.entries(rawMembership)) {
    if (!names.has(id) || !Array.isArray(rows)) continue;
    for (const row of rows as RawMember[]) {
      const bioguide = text(row?.bioguide);
      if (!bioguide || !known.has(bioguide)) continue;
      (memberships[bioguide] ??= []).push([id, normalizeRole(row.title)]);
    }
  }
  for (const list of Object.values(memberships)) {
    list.sort((a, b) => a[0].length - b[0].length || (names.get(a[0]) ?? "").localeCompare(names.get(b[0]) ?? "", "en"));
  }
  const sorted = Object.fromEntries(Object.entries(memberships).sort(([a], [b]) => a.localeCompare(b, "en")));

  return {
    source: "unitedstates/congress-legislators",
    sourceUrl: COMMITTEES_URL,
    membershipSourceUrl: COMMITTEE_MEMBERSHIP_URL,
    projectUrl: "https://github.com/unitedstates/congress-legislators",
    license: "CC0-1.0",
    congress: input.congress,
    retrievedAt: input.retrievedAt,
    committees,
    memberships: sorted,
  };
}

/** Problems that should stop a sync from replacing the checked-in file. */
export function committeeProblems(dataset: CommitteeDataset): string[] {
  const problems: string[] = [];
  const ids = new Set(dataset.committees.flatMap((committee) => [committee.id, ...committee.subcommittees.map((sub) => sub.id)]));
  if (dataset.committees.length < 30) problems.push(`expected about 49 committees, found ${dataset.committees.length}`);
  const members = Object.keys(dataset.memberships).length;
  if (members < 400) problems.push(`expected assignments for about 530 members, found ${members}`);
  for (const [bioguide, list] of Object.entries(dataset.memberships)) {
    for (const [id] of list) if (!ids.has(id)) problems.push(`${bioguide} lists unknown committee ${id}`);
  }
  return problems;
}

/** The Congress number in session on a date: the 119th began Jan. 3, 2025 and the 120th begins Jan. 3, 2027 (noon Eastern). */
export function congressNumber(now: Date): number {
  const year = now.getUTCFullYear();
  const beforeSwearingIn = year % 2 === 1 && now.getTime() < Date.UTC(year, 0, 3, 17);
  return Math.floor(((beforeSwearingIn ? year - 1 : year) - 1789) / 2) + 1;
}

/**
 * Which Congress to label the assignments with. The calendar says the next Congress has started, but the
 * upstream files keep the old assignments until the committees organize. Move to the new number only when
 * at least half of the members' assignments differ from the checked-in file, so a sync right after Jan. 3
 * does not relabel old roles.
 */
export function resolveCongress(input: { existing: Pick<CommitteeDataset, "congress" | "memberships"> | null; next: Pick<CommitteeDataset, "memberships">; now: Date }): number {
  const calendar = congressNumber(input.now);
  const { existing } = input;
  if (!existing) return calendar;
  if (calendar <= existing.congress) return existing.congress;
  const members = Object.keys(input.next.memberships);
  if (members.length === 0) return existing.congress;
  const unchanged = members.filter((id) => JSON.stringify(existing.memberships[id]) === JSON.stringify(input.next.memberships[id])).length;
  return unchanged / members.length >= 0.5 ? existing.congress : calendar;
}

/** One line per member keeps weekly sync pull requests readable. */
export function serializeCommitteeDataset(dataset: CommitteeDataset): string {
  const { memberships, committees, ...head } = dataset;
  const lines = Object.entries(memberships).map(([bioguide, list]) => `    ${JSON.stringify(bioguide)}: ${JSON.stringify(list)}`);
  const committeeLines = committees.map((committee) => `    ${JSON.stringify(committee)}`);
  const headLines = Object.entries(head).map(([key, value]) => `  ${JSON.stringify(key)}: ${JSON.stringify(value)}`);
  return `{\n${headLines.join(",\n")},\n  "committees": [\n${committeeLines.join(",\n")}\n  ],\n  "memberships": {\n${lines.join(",\n")}\n  }\n}\n`;
}
