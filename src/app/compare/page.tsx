import { Button, Icon } from "@/components/ui"; import { pageMeta, section } from "@/lib/model"; import { PageShell, wrapperClasses } from "@/components/layout";
import { HomeCompare } from "@/components/tv/home/HomeView"; import { StatePick } from "@/components/tv/RaceCard";
export const metadata = pageMeta({ title: "Compare", path: "/compare" });
export default function ComparePage() { return (<div> <PageShell nested title="Compare" crumbs={[{ label: "Compare" }]} headerClassName="text-left" lede="Compare Kentucky candidates issue by issue. For other states, see who filed. We do not have their positions yet.">
      <StatePick to="races" label="State" id="state-pick-compare" /></PageShell>
      <HomeCompare lead={false} /> <div className={wrapperClasses}> <p className="flex flex-wrap gap-3 mt-10"> <Button variant="ghost" size="sm" href={section("races").href}>Races to Watch<Icon name="arrow" size="sm" /></Button>
          <Button variant="ghost" size="sm" href={section("ask").href}>Ask the AI Tool how they differ<Icon name="arrow" size="sm" /></Button></p></div></div>); }
