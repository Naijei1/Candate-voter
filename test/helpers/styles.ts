import { readFileSync } from "node:fs";
import { parse } from "postcss";

const stylesheet = parse(readFileSync("src/app/globals.css", "utf8"));

export function palette() {
  const colors = new Map<string, string>();
  stylesheet.walkRules((rule) => {
    if (!rule.selectors.includes(":root")) return;
    rule.walkDecls((declaration) => {
      const alias = /^var\(--([\w-]+)\)$/.exec(declaration.value);
      const value = alias ? colors.get(alias[1]) : declaration.value;
      if (value && /^#[a-f0-9]{6}$/i.test(value)) {
        colors.set(declaration.prop.slice(2), value);
      }
    });
  });
  return colors;
}
