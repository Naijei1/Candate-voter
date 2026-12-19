import { deepEqual, equal } from "node:assert/strict";
import test from "node:test";
import * as client from "@/lib/client";
import * as model from "@/lib/model";
import { STATE_NAMES } from "@/lib/state-names";
import shapes from "@/data/us-states.json";
import { facts } from "../data/states.json";

test("model preserves every client export by identity", () => {
  for (const key of Object.keys(client) as Array<keyof typeof client>) {
    equal(model[key], client[key], key);
  }
});

test("every mapped postal code retains its name", () => {
  for (const { postal } of shapes) {
    const name = postal === "DC" ? "District of Columbia" : facts[postal as keyof typeof facts].name;
    equal(STATE_NAMES[postal], name);
    equal(client.stateName(postal), name);
  }
  equal(client.stateName("ZZ"), "ZZ");
});

test("base paths normalize leading and trailing slashes", () => {
  equal(client.withBasePath("/x", {}), "/x");
  equal(client.withBasePath("/x", { NEXT_PUBLIC_BASE_PATH: "/vote" }), "/vote/x");
  equal(client.withBasePath("x", { NEXT_PUBLIC_BASE_PATH: " vote/ " }), "/vote/x");
});

test("county slugs remove apostrophes and collapse separators", () => {
  equal(client.countySlug(" St. Mary's "), "st-marys");
  equal(client.countySlug("O’Brien"), "obrien");
});

test("initials use the first and last names", () => {
  equal(client.initials("alex"), "A");
  equal(client.initials("  Ana   Maria Cruz  "), "AC");
  equal(client.initials("   "), "");
});

test("follow matching requires both type and id", () => {
  const same = client.matches({ targetType: "jurisdiction", targetId: "KY" });
  equal(same({ targetType: "jurisdiction", targetId: "KY" }), true);
  equal(same({ targetType: "candidate", targetId: "KY" }), false);
  equal(same({ targetType: "jurisdiction", targetId: "OH" }), false);
});

test("day labels preserve dates and convert timestamps to Eastern time", () => {
  equal(client.dayLabel("2026-11-03"), "Nov 3, 2026");
  equal(client.dayLabel("2026-11-03T02:00:00Z"), "Nov 2, 2026");
  equal(client.dayLabel("unknown"), "unknown");
});

test("markdown preserves heading and bold paragraph structure", () => {
  deepEqual(client.parseMarkdown("# Guide\n\n**Vote**"), [
    { type: "h", level: 1, inlines: [{ type: "text", text: "Guide" }] },
    { type: "p", lines: [[{ type: "bold", children: [{ type: "text", text: "Vote" }] }]] },
  ]);
});
