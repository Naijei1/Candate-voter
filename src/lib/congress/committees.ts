import data from "../../../data/congressional-committees.json";
import type { Assignment, Committee, CommitteeDataset, CommitteeRole } from "./committee-build";

const DATASET = data as unknown as CommitteeDataset;

export const COMMITTEE_SOURCE = {
  name: DATASET.source,
  href: DATASET.projectUrl,
  dataUrl: DATASET.sourceUrl,
  membershipUrl: DATASET.membershipSourceUrl,
  congress: DATASET.congress,
  retrievedAt: DATASET.retrievedAt,
} as const;

const BY_ID = new Map<string, { committee: Committee; subcommitteeName: string | null }>();
for (const committee of DATASET.committees) {
  BY_ID.set(committee.id, { committee, subcommitteeName: null });
  for (const sub of committee.subcommittees) BY_ID.set(sub.id, { committee, subcommitteeName: sub.name });
}

export type MemberAssignment = {
  id: string;
  committee: string;
  subcommittee: string | null;
  chamber: Committee["chamber"];
  role: CommitteeRole | null;
  url: string | null;
};

export function assignmentsFor(bioguide: string): MemberAssignment[] {
  const list: Assignment[] = DATASET.memberships[bioguide] ?? [];
  return list.flatMap(([id, role]) => {
    const hit = BY_ID.get(id);
    if (!hit) return [];
    return [{ id, committee: hit.committee.name, subcommittee: hit.subcommitteeName, chamber: hit.committee.chamber, role, url: hit.committee.url }];
  });
}

export function assignmentLabel(item: MemberAssignment): string {
  const place = item.subcommittee ? `${item.committee}: ${item.subcommittee} Subcommittee` : item.committee;
  return item.role ? `${place} (${item.role})` : place;
}

export function leadershipAssignments(items: readonly MemberAssignment[]): MemberAssignment[] {
  return items.filter((item) => item.role && item.role !== "Ex Officio");
}
