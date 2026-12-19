import { pageMeta } from "@/lib/core/meta";

export const metadata = pageMeta({ title: "Officeholders", path: "/officeholders" });
export const revalidate = 3600;

export { default } from "./Officeholders";
