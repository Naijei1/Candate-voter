import { deepEqual } from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import ts from "typescript";

function commentsIn(path: string, text: string): string[] {
  const locations: string[] = [];
  const source = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true);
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
  return locations;
}

function commentLocations(root: string, pattern: RegExp): string[] {
  return readdirSync(root, { recursive: true, encoding: "utf8" }).flatMap((file) => {
    if (!pattern.test(file)) return [];
    const path = join(root, file);
    return commentsIn(path, readFileSync(path, "utf8"));
  });
}

test("application and test TypeScript contain no code comments", () => {
  const locations = [
    ...commentLocations("src", /\.tsx?$/),
    ...commentLocations("test", /\.tsx?$/),
    ...commentLocations("scripts", /\.m?js$/),
  ];
  deepEqual(locations, []);
});

test("comment scan reads TypeScript generics in .ts files", () => {
  deepEqual(commentsIn("snippet.ts", "const f = <T>(x: T) => x; // hi\n"), ["snippet.ts:1"]);
});
