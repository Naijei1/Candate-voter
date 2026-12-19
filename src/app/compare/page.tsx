import { Button, Icon } from "@/components/ui"; import { pageMeta } from "@/lib/core/index"; import { PageShell, wrapperClasses } from "@/components/page/PageShell";
import { HomeCompare } from "@/components/tv/home/HomeHero"; import { section } from "@/lib/tv/nav";
export const metadata = pageMeta({ title: "Compare", path: "/compare" });
export default function ComparePage() { return (<div> <PageShell nested title="Compare" crumbs={[{ href: "/", label: "Home" }, { label: "Compare" }]} headerClassName="mb-8 text-left" lede="Pick a race and any two candidates. Each issue shows what both said, with the source for every line." />
      <HomeCompare lead={false} /> <div className={wrapperClasses}> <p className="flex flex-wrap gap-3 mt-10"> <Button variant="ghost" size="sm" href={section("races").href}>Races to Watch<Icon name="arrow" size="sm" /></Button>
          <Button variant="ghost" size="sm" href={section("ask").href}>Ask the AI Tool how they differ<Icon name="arrow" size="sm" /></Button></p></div></div>); }
