import { HomeAsk, HomeAffects, HomeCompare, HomeHero, HomeMap, HomeNews, HomeRaces } from "@/components/tv/home/HomeView"; import { HomeMoney } from "@/components/tv/money";
export const revalidate = 3600;
export default function HomePage() { return (<div><HomeHero /><HomeMap /><HomeAsk /><HomeNews /><HomeMoney /><HomeRaces /><HomeCompare /><HomeAffects /></div>); }
