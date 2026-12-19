import { pageMeta } from "@/lib/core/meta";
import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { stateName } from "@/lib/data/states";
import { US_POSTALS } from "@/lib/geo/us-states";
import { enabledStates, fullGuideStates, hasFullGuide, isStateCode, stateConfig, type StateConfig } from "@/lib/states";
import { CoveredState, FederalState } from "./StateGuide";

export const revalidate = 3600;
export const runtime = "nodejs";

type PageProps = { params: Promise<{ state: string }> };

function covered(code: string): StateConfig | null {
  return isStateCode(code) && stateConfig(code).enabled ? stateConfig(code) : null;
}

export function generateStaticParams() {
  return fullGuideStates().map((state) => ({ state: state.slug }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const code = (await params).state.toUpperCase();
  if (!US_POSTALS.has(code)) return { title: "State not found" };
  const state = covered(code);
  return pageMeta({
    path: `/states/${code.toLowerCase()}`,
    title: state ? `${state.name} federal races` : stateName(code),
    description: state
      ? hasFullGuide(state)
        ? `U.S. Senate and House races in ${state.name}, with maps by district and county.`
        : `${state.name}'s members of Congress, FEC filings for its U.S. Senate and House races, and its local offices.`
      : undefined,
    robots: state ? undefined : { index: false },
  });
}

export default async function StatePage({ params }: PageProps) {
  const raw = (await params).state;
  const slug = raw.replaceAll("%20", " ").toLowerCase().replaceAll(" ", "-");
  const state = enabledStates().find((row) => row.slug === slug || row.name.toLowerCase().replaceAll(" ", "-") === slug);
  if (!state) notFound();
  if (raw !== state.slug) permanentRedirect(`/states/${state.slug}`);
  return hasFullGuide(state) ? <CoveredState state={state} /> : <FederalState state={state} />;
}
