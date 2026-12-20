import test from "node:test";
import { deepEqual, equal } from "node:assert/strict";
import { zoomReducer as reduce } from "../src/lib/map/zoomState";
const us = { phase: "us" } as const;
test("zoom, pick, retarget and return", () => {
  equal(reduce(us, { type: "ZOOM", code: "ZZ" }), us);
  const entering = reduce(us, { type: "ZOOM", code: "KY", district: "KY-06" });
  equal(entering.phase, "zoomingIn");
  const state = reduce(entering, { type: "ARRIVED" });
  deepEqual(state, { phase: "state", code: "KY", district: "KY-06" });
  const picked = reduce(state, { type: "PICK_DISTRICT", id: "KY-01" });
  deepEqual(picked, { phase: "state", code: "KY", district: "KY-01" });
  equal(reduce(picked, { type: "ZOOM", code: "TX" }).phase, "zoomingIn");
  const leaving = reduce(state, { type: "BACK" });
  equal(leaving.phase, "zoomingOut");
  deepEqual(reduce(entering, { type: "BACK" }), leaving);
  deepEqual(reduce(leaving, { type: "DONE_OUT" }), us);
});
test("reduced motion and split ZIP never select a guessed district", () => {
  const split = reduce(us, { type: "ZOOM", code: "KY", district: null, reduced: true });
  deepEqual(split, { phase: "state", code: "KY", district: null });
  deepEqual(reduce(split, { type: "BACK", reduced: true }), us);
});
test("full guide district map uses the same candidate records as the ballot", async () => {
  const { districtMapFor } = await import("../src/lib/actions");
  const { allRaces } = await import("../src/lib/view");
  const map = await districtMapFor("KY");
  const race = allRaces().find((row) => row.office === "house" && row.district === "06");
  const region = map?.regions.find((row) => row.id === "KY-06");
  equal(region?.raceId, race?.raceId);
  deepEqual(
    region?.candidates.map((person) => person.id),
    race?.people.map((person) => person.id),
  );
});
