import assert from "node:assert/strict";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { DataTable } from "../src/components/page/DataTable";
import { PageShell } from "../src/components/page/PageShell";
import { SourceFooter } from "../src/components/page/SourceFooter";

Object.assign(globalThis, { React });

test("duplicate and blank columns have distinct header and body keys", () => {
  const cols = ["Value", "Value", "", ""].map((label, index) => ({
    label, hideLabel: !label, rowHeader: index === 0, render: () => index,
  }));
  const table = DataTable({ rows: [1], keyOf: row => row, cols });
  assert.ok(React.isValidElement<{ children: React.ReactNode }>(table));
  const html = renderToStaticMarkup(table);
  assert.equal(html.match(/scope="col"/g)?.length, 4);
  assert.equal(html.match(/data-label=/g)?.length, 1);
  let rows = 0;
  function visit(node: React.ReactNode) {
    if (!React.isValidElement<{ children: React.ReactNode }>(node)) return;
    if (node.type === "tr") {
      rows++;
      const keys = React.Children.map(node.props.children, cell => {
        assert.ok(React.isValidElement(cell));
        assert.notEqual(cell.key, null);
        return cell.key;
      });
      assert.equal(new Set(keys).size, cols.length);
    } else React.Children.forEach(node.props.children, visit);
  }
  visit(table);
  assert.equal(rows, 2);
});

test("ledes and sources wrap block content in divs", () => {
  const block = React.createElement("section", null, "Details");
  const shell = renderToStaticMarkup(PageShell({ title: "Guide", lede: block, sources: block }));
  const footer = renderToStaticMarkup(SourceFooter({ children: block }));
  const wrapped = /<div class="[^"]*"><section>Details<\/section><\/div>/g;
  assert.equal(shell.match(wrapped)?.length, 2);
  assert.match(footer, wrapped);
});
