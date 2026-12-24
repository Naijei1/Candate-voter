import { deepEqual, equal, match, ok } from "node:assert/strict";
import test from "node:test";
import { attachCitations } from "../src/lib/chat-citations";
import { parseMarkdown, type ChatSource, type InlineNode } from "../src/lib/client";

const sources: ChatSource[] = [
  { title: "New York House District 1", url: "/races/2026-house-NY-01", as_of: "2026-10-26" },
  { title: "Nick LaLota", url: "/officeholders", as_of: "2026-10-26" },
];

function textOf(nodes: InlineNode[]): string {
  return nodes.map((node) => node.type === "text" ? node.text : textOf(node.children)).join("");
}

function attached(markdown: string) {
  return attachCitations(parseMarkdown(markdown), sources);
}

test("orphaned heading and leading citations move to the end of the answer", () => {
  const blocks = attached("[S1]\n\n### [S2]\n\nCurrent officeholder — Nick LaLota (Republican).");
  equal(blocks.length, 1);
  equal(blocks[0]?.type, "p");
  if (blocks[0]?.type !== "p") return;
  const text = blocks[0].lines.map(textOf).join(" ");
  match(text, /^Current officeholder — Nick LaLota \(Republican\)\./);
  match(text, /\[S1\]/);
  match(text, /\[S2\]/);
  ok(text.indexOf("Current officeholder") < text.indexOf("[S1]"));
  ok(text.indexOf("[S1]") < text.indexOf("[S2]"));
});

test("a trailing citation paragraph joins the answer above it", () => {
  const blocks = attached("Answer.\n\n[S1]");
  equal(blocks.length, 1);
  equal(blocks[0]?.type, "p");
  if (blocks[0]?.type !== "p") return;
  match(blocks[0].lines.map(textOf).join(" "), /^Answer\. \[S1\]$/);
});

test("a citation after a list stays below the list", () => {
  const blocks = attached("- First item\n- Second item\n\n[S1]");
  equal(blocks[0]?.type, "ul");
  if (blocks[0]?.type !== "ul") return;
  deepEqual(blocks[0].items.map(textOf), ["First item", "Second item"]);
  equal(blocks[1]?.type, "p");
  if (blocks[1]?.type !== "p") return;
  match(blocks[1].lines.map(textOf).join(" "), /\[S1\]/);
});

test("a citation-only answer still renders", () => {
  const blocks = attached("[S1]");
  equal(blocks.length, 1);
  equal(blocks[0]?.type, "p");
  if (blocks[0]?.type !== "p") return;
  match(blocks[0].lines.map(textOf).join(" "), /\[S1\]/);
});

test("inline citations stay in place", () => {
  const parsed = parseMarkdown("Nick LaLota holds the seat [S1] and filed again [S2].");
  deepEqual(attachCitations(parsed, sources), parsed);
});

test("an internal source link is treated like a citation marker", () => {
  const blocks = attached("Current officeholder — Nick LaLota (Republican).\n\n[District 1](/races/2026-house-NY-01)");
  equal(blocks.length, 1);
  equal(blocks[0]?.type, "p");
  if (blocks[0]?.type !== "p") return;
  const line = blocks[0].lines[0] ?? [];
  match(textOf(line), /^Current officeholder — Nick LaLota \(Republican\)\./);
  ok(line.some((node) => node.type === "link" && node.href === "/races/2026-house-NY-01"));
});
