import { equal, ok } from "node:assert/strict";
import test from "node:test";
import { photoForOffice, portraitFor } from "../src/lib/photos";

test("office photo lookup requires the current officeholder name", () => {
  ok(photoForOffice("ky-governor", "Andy Beshear"));
  equal(photoForOffice("ky-governor", "Former Governor"), null);
  ok(portraitFor("ky-governor"));
  ok(portraitFor("M000355"));
  ok(portraitFor("S6KY00286"));
});
