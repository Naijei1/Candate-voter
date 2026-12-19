import { pageMeta } from "@/lib/core/meta";
import { loadPerson } from "@/lib/tv/loaders";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { allPeople } from "@/lib/tv/people";
import { CandidateProfile } from "./CandidateProfile";

export const revalidate = 3600;
export const runtime = "nodejs";

type PageProps = { params: Promise<{ candidateId: string }> };

export function generateStaticParams() {
  return allPeople().map((person) => ({ candidateId: person.id }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const id = (await params).candidateId;
  const person = loadPerson(id);
  if (!person) return { title: "Candidate not found" };
  return pageMeta({
    title: person.name,
    path: `/candidates/${encodeURIComponent(person.id)}`,
    description: `${person.name}, ${person.role} for ${person.race.title}: verified facts, statements and campaign money, each with its source.`,
  });
}

export default async function CandidatePage({ params }: PageProps) {
  const id = (await params).candidateId;
  const person = loadPerson(id);
  if (!person) notFound();
  return <CandidateProfile person={person} />;
}
