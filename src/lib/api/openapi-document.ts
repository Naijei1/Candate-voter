import { info, paths as ROUTES, security, tags, components } from "../../data/openapi.json";
type Fields = Record<string, unknown>;
function entries(group: Fields, indent = ""): string[] {
  return Object.entries(group).flatMap(([name, value]) => {
    const key = indent + (/^\d+$/.test(name) ? JSON.stringify(name) : name) + ":";
    if (value && typeof value === "object" && !Array.isArray(value) && Object.keys(value).length) { return [key, ...entries(value as Fields, indent + "  ")]; }
    if (name === "required" && Array.isArray(value)) return [key + " [" + value.join(", ") + "]"];
    if (name === "operationId") return [key + " " + value];
    return [key + " " + JSON.stringify(value)];
  });
}

const contract = entries({security, tags, paths: ROUTES, components}).join("\n");
export function openApiDocument(serverUrl: string): string {
  return [ "openapi: 3.0.3", "info: " + JSON.stringify(info), "servers:", "  - url: " + serverUrl, "    description: This host", contract, "", ].join("\n");
}
