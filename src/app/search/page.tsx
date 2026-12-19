import { buildMetadata } from "@/lib/seo";

export const metadata = buildMetadata("Search", "/search", { robots: { index: false } });

export { default } from "./Search";
