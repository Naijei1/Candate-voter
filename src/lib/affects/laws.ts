import profiles from "../../../data/ky-profiles.json";
import notesFile from "../../../data/affects-me-notes.json";
import officeholders from "../../../data/ky-congressional-officeholders.json";
import { dayLabel } from "../client-core";
import type { Action, Claim, DetailTag, Note, NotesFile, Row, Stage } from "./types";

type VoteRow = {
  bill: string;
  title: string;
  date: string;
  roll: number;
  sourceUrl: string;
  lawUrl: string;
  lawSigned: string;
  vote: string;
};

const notes = notesFile as NotesFile;
const NOTE_BY_KEY = new Map(notes.notes.map((note) => [`${note.bill}#${note.roll}`, note]));
const MEMBER_NAME = new Map(
  (officeholders as Array<{ name: string; district: number | null; fecIds: string[] }>).flatMap((row) =>
    row.fecIds.map((id) => [id, { name: row.name, district: row.district }] as const),
  ),
);

export function notesCheckedOn(): string {
  return notes.checkedOn;
}

export function houseVoters(): Record<string, string> {
  return notes.houseVoters;
}

export function stageOf(input: { signed?: string | null; effective?: { quote?: string; date?: string } | null; checkedOn: string }): Stage {
  if (input.effective?.quote && input.effective.date && input.effective.date <= input.checkedOn) return "effect";
  if (input.signed) return "passed";
  return "proposed";
}

function clerkVoteUrl(sourceUrl: string, date: string, roll: number): string {
  const year = date.slice(0, 4);
  if (/^\d{4}$/.test(year)) return `https://clerk.house.gov/Votes/${year}${roll}`;
  return sourceUrl;
}

function lawNumberOf(lawUrl: string): string | undefined {
  const match = /PLAW-(\d+)publ(\d+)/i.exec(lawUrl);
  return match ? `Public Law ${match[1]}-${match[2]}` : undefined;
}

function detailsUrl(lawUrl: string): string {
  const match = /PLAW-(\d+)publ(\d+)/i.exec(lawUrl);
  return match ? `https://www.govinfo.gov/app/details/PLAW-${match[1]}publ${match[2]}` : lawUrl;
}

function uniqueLaws(): VoteRow[] {
  const seen = new Map<string, VoteRow>();
  for (const person of Object.values(profiles.candidates)) {
    for (const vote of person.votes ?? []) {
      const key = `${vote.bill}#${vote.roll}`;
      if (!seen.has(key)) seen.set(key, vote);
    }
  }
  return [...seen.values()];
}

function votesFor(bill: string, roll: number): Record<string, { name: string; vote: string }> {
  const votes: Record<string, { name: string; vote: string }> = {};
  for (const [district, id] of Object.entries(notes.houseVoters)) {
    const person = profiles.candidates[id as keyof typeof profiles.candidates];
    const row = person?.votes?.find((vote) => vote.bill === bill && vote.roll === roll);
    const member = MEMBER_NAME.get(id);
    if (row && member) votes[district] = { name: member.name, vote: row.vote };
  }
  return votes;
}

function claimRow(key: string, label: string, claim?: Claim): Row | null {
  if (!claim) return null;
  return { key, label, text: claim.text, section: claim.section };
}

function missingOf(note: Note | undefined): string[] {
  if (!note) return ["plain-language summary"];
  const missing: string[] = [];
  if (!note.why) missing.push("why it was introduced");
  if (!note.changes) missing.push("what it changes");
  if (!note.who) missing.push("who is affected");
  if (!note.effective) missing.push("effective date");
  if (!note.costs) missing.push("costs, services and daily life");
  if (!note.eligible) missing.push("who qualifies");
  if (!note.exempt) missing.push("exemptions");
  if (!note.todo) missing.push("what you may need to do");
  return missing;
}

export function buildAffectsActions(): Action[] {
  return uniqueLaws().map((law) => {
    const note = NOTE_BY_KEY.get(`${law.bill}#${law.roll}`);
    const rows = [
      claimRow("why", "Why it was introduced", note?.why),
      claimRow("changes", "What it changes", note?.changes),
      claimRow("who", "Who is affected", note?.who),
      note?.effective ? { key: "effective", label: "When it takes effect", text: note.effective.text, section: note.effective.section } : null,
      claimRow("costs", "Costs, services and daily life", note?.costs),
      claimRow("eligible", "Who qualifies", note?.eligible),
      claimRow("exempt", "Who is exempt", note?.exempt),
      claimRow("todo", "What you may need to do", note?.todo),
    ].filter((row): row is Row => Boolean(row));
    const lawNumber = lawNumberOf(law.lawUrl);
    return {
      id: `${law.bill}-${law.roll}`,
      level: "federal",
      stage: stageOf({ signed: law.lawSigned, effective: note?.effective ?? null, checkedOn: notes.checkedOn }),
      stageDate: law.lawSigned,
      title: note?.name ?? law.title,
      officialTitle: law.title,
      bill: law.bill,
      lawNumber,
      answer: note?.answer.text,
      reach: note?.reach,
      tags: (note?.tags ?? []) as DetailTag[],
      effects: (note?.effects ?? []).map((effect) => ({ tag: effect.tag, text: effect.text })),
      rows,
      missing: missingOf(note),
      votes: votesFor(law.bill, law.roll),
      houseVote: { date: law.date, roll: law.roll },
      sources: [
        { label: lawNumber ?? "Public law", href: detailsUrl(law.lawUrl) },
        { label: `House roll call ${law.roll}`, href: clerkVoteUrl(law.sourceUrl, law.date, law.roll) },
      ],
      noted: Boolean(note),
    };
  });
}

export function signedLabel(date: string): string {
  return `Signed into law ${dayLabel(date)}`;
}
