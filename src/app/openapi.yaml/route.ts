import { textRoute } from "@/lib/text-route";
export const dynamic = "force-dynamic";
export const GET = textRoute("openapi.yaml", "application/yaml", "__SERVER_URL__");
