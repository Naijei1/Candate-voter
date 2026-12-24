import { deepEqual, equal, ok } from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { chooseNameMatch, evaluateNameMatch, fecNamesMatch, middleConflict, namesAlign, parseFecName, parsePersonName, stateTied, suffixConflict } from "../scripts/photos/match.mjs";
import { reviewFor } from "../scripts/photos/reviews.mjs";

const reviews = JSON.parse(readFileSync("data/photo-reviews.json", "utf8")) as Record<string, { decision: string; wikidata?: string }>;

const audit = [
  { key: "H6CA07142:Q263149", fecName: "LEE, ERICA", state: "CA", office: "H", stateName: "California", entity: { id: "Q263149", label: "Erica Leerhsen", aliases: ["Erica Lee"], description: "American actress", human: true, dead: false, politician: false, positions: [], candidacies: [], image: "EricaLeerhsenPhotoshot.jpg" }, hit: { matchType: "alias" } },
  { key: "H6CA06268:Q21005041", fecName: "BENNETT, CHRISTOPHER JERMAN", state: "CA", office: "H", stateName: "California", entity: { id: "Q21005041", label: "Isabella Bennett", aliases: ["Rabbit Bennett"], description: "American musician", human: true, dead: false, politician: false, positions: [], candidacies: [] }, hit: { matchType: "alias" } },
  { key: "H6CA18172:Q21006212", fecName: "LEWIS, SHANE", state: "CA", office: "H", stateName: "California", entity: { id: "Q21006212", label: "Shane Lewis", aliases: [], description: "American racing driver", human: true, dead: false, politician: false, positions: [], candidacies: [] }, hit: { matchType: "label" } },
  { key: "S6NH00208:Q887489", fecName: "SUNUNU, JOHN E", state: "NH", office: "S", stateName: "New Hampshire", entity: { id: "Q887489", label: "John H. Sununu", aliases: ["John Sununu"], description: "American politician, 75th Governor of New Hampshire", human: true, dead: false, politician: true, positions: ["Q1"], candidacies: [], jurisdictions: [] }, hit: { matchType: "label" } },
  { key: "S6NC00373:Q5292326", fecName: "BROWN, DON", state: "NC", office: "S", stateName: "North Carolina", entity: { id: "Q5292326", label: "Don Brown", aliases: [], description: "American fiction writer", human: true, dead: false, politician: false, positions: [], candidacies: [] }, hit: { matchType: "label" } },
  { key: "H6TX32118:Q1393215", fecName: "SHAITO, ZAIN", state: "TX", office: "H", stateName: "Texas", entity: { id: "Q1393215", label: "Zain Shaito", aliases: [], description: "pentathlete", human: true, dead: false, politician: false, positions: [], candidacies: [] }, hit: { matchType: "label" } },
  { key: "H6AL07190:Q6911781", fecName: "MURPHY, MORGAN W. W.", state: "AL", office: "H", stateName: "Alabama", entity: { id: "Q6911781", label: "Morgan Murphy", aliases: [], description: "American author and former Pentagon press secretary", human: true, dead: false, politician: false, positions: [], candidacies: [] }, hit: { matchType: "label" } },
];

test("photo reviews seed all seven audit rejections", () => {
  equal(Object.keys(reviews).length >= 7, true);
  for (const row of audit) {
    equal(reviews[row.key]?.decision, "reject", row.key);
    equal(reviews[row.key]?.wikidata, row.entity.id, row.key);
  }
});

test("all seven audit matches are rejected by reviews and name rules", () => {
  for (const row of audit) {
    const candidateId = row.key.split(":")[0];
    equal(reviewFor(reviews, candidateId, row.entity.id, row.entity.image)?.decision, "reject", row.key);
    const result = evaluateNameMatch({ fecName: row.fecName, name: row.fecName, state: row.state, office: row.office, stateName: row.stateName }, row.entity, row.hit);
    equal(result.accept, false, `${row.key} ${result.reason}`);
  }
});

test("middle initials and suffixes block relative mismatches", () => {
  equal(middleConflict(parseFecName("SUNUNU, JOHN E"), parsePersonName("John H. Sununu")), true);
  equal(suffixConflict(parseFecName("CARL, JERRY LEE, JR"), parsePersonName("Jerry Carl Sr")), true);
  equal(namesAlign("SUNUNU, JOHN E", "John E. Sununu").ok, true);
  equal(namesAlign("SUNUNU, JOHN E", "John H. Sununu").ok, false);
  equal(fecNamesMatch("BARR, GARLAND ANDY", "Andy Barr"), true);
  equal(fecNamesMatch("EL-SAYED, ABDUL", "Abdul El-Sayed"), true);
  equal(fecNamesMatch("GONZALES-TORRES, ANGELA", "Angela Gonzales-Torres"), true);
});

test("common nicknames match when the label supports them", () => {
  equal(namesAlign("SMITH, ROBERT", "Bob Smith").ok, true);
  equal(namesAlign("SMITH, ROBERT", "Bob Smith").nickname, true);
  const accepted = evaluateNameMatch(
    { fecName: "SMITH, ROBERT", office: "H", stateName: "Ohio", stateQid: "Q1397" },
    { id: "Q1", label: "Bob Smith", aliases: ["Robert Smith"], description: "Ohio politician", human: true, dead: false, politician: true, positions: ["Qp"], candidacies: [], positionLabels: ["Ohio House of Representatives"], jurisdictions: ["Q1397"] },
    { matchType: "label" },
  );
  equal(accepted.accept, true);
});

test("alias-only hits and ambiguous results go to review", () => {
  const alias = evaluateNameMatch(
    { fecName: "LEE, ERICA", office: "H", stateName: "California" },
    { id: "Q263149", label: "Erica Leerhsen", aliases: ["Erica Lee"], description: "American actress", human: true, politician: false },
    { matchType: "alias" },
  );
  equal(alias.accept, false);
  equal(alias.queue, true);
  const choice = chooseNameMatch(
    { fecName: "BROWN, DON", office: "S", stateName: "North Carolina", stateQid: "Q1454" },
    [
      { id: "Q1", label: "Don Brown", aliases: [], description: "North Carolina politician", human: true, dead: false, politician: true, positions: ["Qp"], candidacies: [], jurisdictions: ["Q1454"] },
      { id: "Q2", label: "Don Brown", aliases: [], description: "North Carolina politician", human: true, dead: false, politician: true, positions: ["Qr"], candidacies: [], jurisdictions: ["Q1454"] },
    ],
    [{ id: "Q1", matchType: "label" }, { id: "Q2", matchType: "label" }],
  );
  equal(choice.status, "queue");
  equal(choice.reason, "ambiguous results");
  deepEqual(choice.queued.map((row: { entity: { id: string } }) => row.entity.id).sort(), ["Q1", "Q2"]);
});

test("state matching uses whole state names", () => {
  equal(stateTied({ description: "West Virginia politician", politician: true, positions: [], candidacies: [] }, "Virginia", null), false);
  equal(stateTied({ description: "Virginia politician", politician: true, positions: [], candidacies: [] }, "Virginia", null), true);
  equal(stateTied({ description: "West Virginia politician", politician: true, positions: [], candidacies: [] }, "West Virginia", null), true);
  equal(stateTied({ description: "Arkansas politician", politician: true, positions: [], candidacies: [] }, "Kansas", null), false);
  equal(stateTied({ description: "Kansas politician", politician: true, positions: [], candidacies: [] }, "Kansas", null), true);
  equal(stateTied({ description: "Arkansas politician", politician: true, positions: [], candidacies: [] }, "Arkansas", null), true);
  equal(stateTied({ description: "American politician", politician: true, positions: [], candidacies: [], positionLabels: ["West Virginia House of Delegates"] }, "Virginia", null), false);
  equal(stateTied({ description: "American politician", politician: true, positions: [], candidacies: [], positionLabels: ["Arkansas House of Representatives"] }, "Kansas", null), false);
});

test("ambiguous queue output includes the accepted entity", () => {
  const choice = chooseNameMatch(
    { fecName: "BROWN, DON", office: "S", stateName: "North Carolina", stateQid: "Q1454" },
    [
      { id: "Q1", label: "Don Brown", aliases: [], description: "North Carolina politician", human: true, dead: false, politician: true, positions: ["Qp"], candidacies: [], jurisdictions: ["Q1454"] },
      { id: "Q2", label: "Don Brown", aliases: [], description: "American author", human: true, dead: false, politician: false, positions: [], candidacies: [] },
    ],
    [{ id: "Q1", matchType: "label" }, { id: "Q2", matchType: "label" }],
  );
  equal(choice.status, "queue");
  equal(choice.reason, "ambiguous results");
  deepEqual(choice.queued.map((row: { entity: { id: string } }) => row.entity.id).sort(), ["Q1", "Q2"]);
});

test("birthplace alone does not tie a person to a state", () => {
  const result = evaluateNameMatch(
    { fecName: "DOE, JANE", office: "H", stateName: "Iowa", stateQid: "Q1546" },
    { id: "Q9", label: "Jane Doe", aliases: [], description: "American politician", human: true, dead: false, politician: true, positions: ["Qp"], candidacies: [], jurisdictions: [], positionLabels: ["United States representative"], birthplace: "Iowa" },
    { matchType: "label" },
  );
  equal(result.accept, false);
  ok(result.queue);
});
