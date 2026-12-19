import { pageMeta } from "@/lib/core/meta";

export const metadata = pageMeta({ title: "Sources and methodology", path: "/sources" });
export const revalidate = 3600;

export { default } from "./Sources";
