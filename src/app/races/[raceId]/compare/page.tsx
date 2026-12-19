import { pageMeta } from "@/lib/core/meta";
import { loadRace } from "@/lib/tv/loaders";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { lastName } from "@/lib/tv/party";
import { defaultPair, mainRival, type PersonView, type RaceView } from "@/lib/tv/people";
import { Comparison } from "./Comparison";

export const runtime = "nodejs";

type PageProps = {
  params: Promise<{ raceId: string }>;
  searchParams: Promise<{ a?: string | string[]; b?: string | string[] }>;
};

function one(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function pick(race: RaceView, a?: string, b?: string): [PersonView, PersonView] | null {
  const find = (id?: string) => race.people.find((person) => person.id === id) ?? null;
  let first = find(a);
  let second = find(b);
  if (first && second && first.id === second.id) second = null;
  if (!first && !second) return defaultPair(race);
  if (first && !second) second = mainRival(race, first.id);
  if (!first && second) first = mainRival(race, second.id);
  return first && second ? [first, second] : null;
}

export async function generateMetadata({ params, searchParams }: PageProps): Promise<Metadata> {
  const race = loadRace((await params).raceId);
  if (!race) return { title: "Compare" };
  const query = await searchParams;
  const pair = pick(race, one(query.a), one(query.b));
  return pageMeta({ title: pair ? `Compare ${lastName(pair[0].name)} and ${lastName(pair[1].name)}` : `Compare · ${race.title}`, path: `/races/${race.raceId}/compare` });
}

export default async function ComparePage({ params, searchParams }: PageProps) {
  const race = loadRace((await params).raceId);
  if (!race) notFound();
  const query = await searchParams;
  const pair = pick(race, one(query.a), one(query.b));
  if (!pair) notFound();
  return <Comparison race={race} pair={pair} />;
}
