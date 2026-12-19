import { HomeAsk, HomeAffects, HomeCompare, HomeHero, HomeMap, HomeNews, HomeRaces } from "@/components/tv/home/HomeHero"; import { HomeMoney } from "@/components/tv/home/HomeMoney";
export const revalidate = 3600;
export default function HomePage() { return (<div><HomeHero /><HomeMap /><HomeAsk /><HomeNews /><HomeMoney /><HomeRaces /><HomeCompare /><HomeAffects /></div>); }
