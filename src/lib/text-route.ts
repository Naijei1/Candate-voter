import { readFileSync } from "node:fs";
import { join } from "node:path";
import { basePathFromEnv } from "./model";
import { originFromRequest } from "./api";

export function textRoute(file: string, type: string, placeholder: string) {
  return (request: Request) => {
    const template = readFileSync(join(process.cwd(), "data", file), "utf8");
    const root = originFromRequest(request) + basePathFromEnv();
    const headers = { "Content-Type": type + "; charset=utf-8", "Cache-Control": "public, max-age=300" };
    return new Response(template.replaceAll(placeholder, () => root), { headers });
  };
}
