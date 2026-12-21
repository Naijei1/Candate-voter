import { HomeAsk, HomeAffects, HomeCompare, HomeHero, HomeMap, HomeNews, HomeRaces } from "@/components/tv/home/HomeView"; import { HomeMoney } from "@/components/tv/home/HomeMoney";
export const revalidate = 3600;
export default function HomePage() { return (<div><HomeHero /><HomeMap /><HomeRaces /><HomeCompare /><HomeAsk /><HomeMoney /><HomeNews /><HomeAffects /></div>); }
