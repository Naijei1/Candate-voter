import { pageMeta } from "@/lib/core/meta";

export const metadata = pageMeta({
  title: "History: presidents and Congress",
  path: "/history",
  description: "Every U.S. president and vice president since 1789, and which party held the Senate and the House in each Congress.",
});
export const revalidate = 3600;

export { default } from "./History";
