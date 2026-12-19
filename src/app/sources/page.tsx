import { buildMetadata } from "@/lib/seo";

export const metadata = buildMetadata("Sources and methodology", "/sources");
export const revalidate = 3600;

export { default } from "./Sources";
