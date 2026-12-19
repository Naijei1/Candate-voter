import { readFileSync } from "node:fs";
import { parse } from "postcss";

const stylesheet = parse(readFileSync("src/app/globals.css", "utf8"));

export function palette(theme: "dark" | "light") {
  const colors = new Map<string, string>();
  stylesheet.walkRules((rule) => {
    if (!rule.selectors.includes(`[data-theme="${theme}"]`)) return;
    rule.walkDecls((declaration) => {
      if (/^#[a-f0-9]{6}$/i.test(declaration.value)) {
        colors.set(declaration.prop.slice(2), declaration.value);
      }
    });
  });
  return colors;
}
