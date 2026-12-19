import { buildMetadata } from "@/lib/seo";

export const metadata = buildMetadata("History: presidents and Congress", "/history", {
  description: "Every U.S. president and vice president since 1789, and which party held the Senate and the House in each Congress.",
});
export const revalidate = 3600;

export { default } from "./History";
