import Link from "next/link";
import { Hero } from "@/components/tv/Hero";
import { ElectionStatus } from "@/components/tv/Status";
import { stateConfig } from "@/lib/states";

export const revalidate = 3600;

export default function HomePage() {
  const state = stateConfig();
  const sources = [state.filings.name, state.results.sourceName.replace(new RegExp(`^${state.code} `), `${state.name} `), "Federal Election Commission", "Clerk of the U.S. House", "U.S. Census Bureau"];
  return (
    <>
      <Hero />

      <section className="hstat" aria-label="Election status">
        <div className="wrap">
          <ElectionStatus where />
        </div>
      </section>

      <section className="wrap hsrc" aria-label="Where our facts come from">
        <p>
          Facts from the {sources.slice(0, -1).join(", ")} and {sources.at(-1)}. <Link href="/sources">All sources</Link>
        </p>
      </section>
    </>
  );
}
