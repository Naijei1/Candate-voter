import { pageMeta } from "@/lib/core/index";

export const metadata = pageMeta({ title: "Officeholders", path: "/officeholders" });
export const revalidate = 3600;

export { default } from "./Officeholders";
