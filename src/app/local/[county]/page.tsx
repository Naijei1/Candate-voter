import { pageMeta } from "@/lib/core/meta";
import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { stateMap } from "@/lib/geo/state-maps";
import { countySlug } from "@/lib/local/offices";
import { stateConfig } from "@/lib/states";
import { CountyGuide } from "./CountyGuide";

export const revalidate = 3600;

type PageProps = { params: Promise<{ county: string }> };

const countyFor = cache((slug: string) => {
  return stateMap().counties.find((county) => countySlug(county.name) === slug) ?? null;
});

export function generateStaticParams() {
  return stateMap().counties.map((county) => ({ county: countySlug(county.name) }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const county = countyFor((await params).county);
  if (!county) return { title: "County not found" };
  const state = stateConfig();
  return pageMeta({
    title: `${county.name} County, ${state.name}: local races`,
    path: `/local/${countySlug(county.name)}`,
    description: `The local offices ${county.name} County voters elect, the county clerk’s website and the federal races on this county’s ballot.`,
  });
}

export default async function CountyPage({ params }: PageProps) {
  const county = countyFor((await params).county);
  if (!county) notFound();
  return <CountyGuide county={county} />;
}
