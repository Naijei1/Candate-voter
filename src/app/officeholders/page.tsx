import { buildMetadata } from "@/lib/seo";

export const metadata = buildMetadata("Officeholders", "/officeholders");
export const revalidate = 3600;

export { default } from "./Officeholders";
