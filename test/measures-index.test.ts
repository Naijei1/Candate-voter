import { SECTIONS } from "../src/lib/tv/nav";
import assert from "node:assert/strict";
import test from "node:test";

test("the eight homepage sections keep their order and destinations", () => { assert.deepEqual(SECTIONS.slice(0, 8).map(({ href }) => href), [ "/states", "/ask", "/news", "/finance", "/races", "/compare", "/affects-me", "/videos" ]); assert.ok(SECTIONS.every(({ href }) => String(href) !== "/polls")); });
