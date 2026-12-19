import { readFileSync } from "node:fs";

export const styles = readFileSync("src/app/globals.css", "utf8").replace(
  /@import "(\.\.\/styles\/[\w-]+\.css)";/g,
  (_, path) => readFileSync(`src/app/${path}`, "utf8"),
);
