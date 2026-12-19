import { deepEqual } from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import ts from "typescript";

test("application and test TypeScript contain no code comments", () => {
  const locations = new Set<string>();
  for (const root of ["src", "test"]) {
    for (const file of readdirSync(root, { recursive: true, encoding: "utf8" })) {
      if (!/\.tsx?$/.test(file)) continue;
      const path = join(root, file);
      const text = readFileSync(path, "utf8");
      const source = ts.createSourceFile(path, text, ts.ScriptTarget.Latest);
      function visit(node: ts.Node) {
        if (node.kind !== ts.SyntaxKind.JsxText && node.getFullWidth() > node.getWidth(source)) {
          const trivia = text.slice(node.pos, node.getStart(source));
          if (trivia.includes("/")) {
            const line = source.getLineAndCharacterOfPosition(node.pos + trivia.indexOf("/")).line;
            locations.add(`${path}:${line + 1}`);
          }
        }
        for (const child of node.getChildren(source)) visit(child);
      }
      visit(source);
    }
  }
  deepEqual([...locations], []);
});
