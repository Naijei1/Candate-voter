import { deepEqual } from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import ts from "typescript";

function commentLocations(root: string, pattern: RegExp, kind: ts.ScriptKind): string[] {
  const locations: string[] = [];
  for (const file of readdirSync(root, { recursive: true, encoding: "utf8" })) {
    if (!pattern.test(file)) continue;
    const path = join(root, file);
    const text = readFileSync(path, "utf8");
    const source = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, kind);
    function visit(node: ts.Node) {
      if (node.kind !== ts.SyntaxKind.JsxText && node.getFullWidth() > node.getWidth(source)) {
        const trivia = text.slice(node.pos, node.getStart(source));
        if (trivia.includes("/")) {
          const line = source.getLineAndCharacterOfPosition(node.pos + trivia.indexOf("/")).line;
          locations.push(`${path}:${line + 1}`);
        }
      }
      for (const child of node.getChildren(source)) visit(child);
    }
    visit(source);
  }
  return locations;
}

test("application and test TypeScript contain no code comments", () => {
  const locations = [
    ...commentLocations("src", /\.tsx?$/, ts.ScriptKind.TSX),
    ...commentLocations("test", /\.tsx?$/, ts.ScriptKind.TSX),
    ...commentLocations("scripts", /\.m?js$/, ts.ScriptKind.JS),
  ];
  deepEqual(locations, []);
});
