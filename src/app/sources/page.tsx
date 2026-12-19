import { pageMeta } from "@/lib/model";
export const metadata = pageMeta({ title: "Sources and methodology", path: "/sources" });
export const revalidate = 3600;
export { default } from "./Sources";
