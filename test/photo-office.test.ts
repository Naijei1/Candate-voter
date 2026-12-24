import { equal, ok } from "node:assert/strict";
import test from "node:test";
import { photoForIncomingSeat, photoForOffice, portraitFor, samePhotoName } from "../src/lib/photos";

test("office photo lookup requires the current officeholder name", () => {
  ok(photoForOffice("ky-governor", "Andy Beshear"));
  equal(photoForOffice("ky-governor", "Former Governor"), null);
  ok(portraitFor("ky-governor"));
  ok(portraitFor("M000355"));
  ok(portraitFor("S6KY00286"));
  equal(portraitFor("H6KY02068"), null);
  equal(portraitFor("H6KY03223"), null);
  equal(portraitFor("H6KY04189"), null);
  equal(portraitFor("H6KY05202"), null);
  equal(portraitFor("H6KY06234"), null);
});

test("incoming seat photos require the current winner name", () => {
  const seat = { name: "Abdul El-Sayed", status: "unofficial", bioguide: null, state: "MI", office: "senate", district: null, senateClass: 2 };
  ok(photoForIncomingSeat(seat));
  ok(photoForIncomingSeat({ ...seat, name: "Abdul El Sayed" }));
  equal(samePhotoName("Abdul El-Sayed", "Abdul El Sayed"), true);
  equal(photoForIncomingSeat({ ...seat, name: "Someone Else" }), null);
});
