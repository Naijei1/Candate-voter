import { equal, ok } from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { photoForIncomingSeat, photoForOffice, portraitFor, samePhotoName } from "../src/lib/photos";
import { coverage } from "../scripts/photos/report.mjs";
import { samePhotoName as scriptSamePhotoName } from "../scripts/photos/match.mjs";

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

test("incoming photo names allow middle names, initials, suffixes, and nicknames", () => {
  equal(samePhotoName("Mary Peltola", "Mary Sattler Peltola"), true);
  equal(samePhotoName("Hal Rogers", "Harold Rogers"), true);
  equal(samePhotoName("Peggy Flanagan", "Margaret Flanagan"), true);
  equal(samePhotoName("Chris Coons", "Christopher A. Coons"), true);
  equal(samePhotoName("Brett Guthrie", "S. Brett Guthrie"), true);
  equal(samePhotoName("Harold Rogers", "Hal Rogers"), true);
  equal(scriptSamePhotoName("Peggy Flanagan", "Margaret Flanagan"), true);
  equal(scriptSamePhotoName("Hal Rogers", "Harold Rogers"), true);
  equal(samePhotoName("Harold Rogers", "James Comer"), false);
  equal(samePhotoName("Mary Peltola", "Mary Smith"), false);
});

test("all currently resolved incoming seats still return their photo", () => {
  const seats = (JSON.parse(readFileSync("data/incoming-congress-120.json", "utf8")) as { seats: Array<{ name: string | null; status: string; bioguide: string | null; state: string; office: string; district: number | null; senateClass: number | null }> }).seats.filter((seat) => seat.status !== "pending" && seat.name);
  const resolved = seats.filter((seat) => photoForIncomingSeat(seat));
  equal(seats.length, 531);
  equal(resolved.length, 449);
  const store = JSON.parse(readFileSync("data/candidate-photos.json", "utf8"));
  const report = coverage(store, { members: [], former: [], governors: [], campaigns: [], incoming: seats });
  equal(report.incoming.have, 449);
  equal(report.incoming.total, 531);
  const peltola = seats.find((seat) => seat.state === "AK" && seat.office === "senate" && seat.senateClass === 2);
  const rogers = seats.find((seat) => seat.state === "KY" && seat.office === "house" && seat.district === 5);
  ok(peltola && photoForIncomingSeat(peltola));
  ok(rogers && photoForIncomingSeat(rogers));
  equal(photoForIncomingSeat({ ...peltola!, name: "Someone Else", bioguide: null }), null);
  equal(photoForIncomingSeat({ name: "Different Winner", status: "unofficial", bioguide: null, state: "MI", office: "senate", district: null, senateClass: 2 }), null);
});
