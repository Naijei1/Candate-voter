import { HomeAffects } from "@/components/tv/home/HomeAffects";
import { HomeAsk } from "@/components/tv/home/HomeAsk";
import { HomeCompare } from "@/components/tv/home/HomeCompare";
import { HomeHero } from "@/components/tv/home/HomeHero";
import { HomeMap } from "@/components/tv/home/HomeMap";
import { HomeMoney } from "@/components/tv/home/HomeMoney";
import { HomeNews } from "@/components/tv/home/HomeNews";
import { HomeRaces } from "@/components/tv/home/HomeRaces";

export const revalidate = 3600;

/** One long scroll, eight sections, in the order of the top bar. Each section links to its full page. */
export default function HomePage() {
  return (
    <div className="home">
      <HomeHero />
      <HomeMap />
      <HomeAsk />
      <HomeNews />
      <HomeMoney />
      <HomeRaces />
      <HomeCompare />
      <HomeAffects />
    </div>
  );
}
