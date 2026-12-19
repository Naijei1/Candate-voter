import { pageMeta } from "@/lib/model";
export const metadata = pageMeta({ title: "Search", path: "/search",  robots: { index: false } });
export { default } from "./Search";
