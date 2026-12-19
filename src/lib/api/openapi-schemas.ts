import docs from "../../content/openapi-descriptions.json";

type Fields = Record<string, unknown>;

export const schema = (name: string) => ({ $ref: "#/components/schemas/" + name });

const text = { type: "string" };
const nullableText = { ...text, nullable: true };
const nullableUri = { ...nullableText, format: "uri" };

function objectSchema(required: string[], properties: Fields) {
  return { type: "object", required, properties };
}

export const schemas = {
  ApiVersion: { type: "integer", enum: [1] },
  FollowTarget: objectSchema(["targetType", "targetId"], {
    targetType: { type: "string", enum: ["race", "candidate", "jurisdiction", "measure", "issue"] },
    targetId: { type: "string", maxLength: 81 },
  }),
  FollowList: objectSchema(["version", "follows"], {
    version: schema("ApiVersion"),
    follows: { type: "array", items: { allOf: [schema("FollowTarget"), { type: "object", required: ["userId", "createdAt"], properties: { userId: text, createdAt: { type: "string", format: "date-time" } } }] } },
  }),
  WriteResult: objectSchema(["version", "ok"], {
    version: schema("ApiVersion"),
    ok: { type: "boolean", enum: [true] },
  }),
  Geography: {
    type: "object", nullable: true,
    properties: {
      state: { type: "string", enum: ["KY"] },
      year: { type: "integer", nullable: true },
      zip: nullableText,
      district: nullableText,
    },
  },
  PreferenceInput: {
    type: "object",
    description: "Supply geography, issues, or both. Null geography clears the saved place.",
    properties: {
      geography: schema("Geography"),
      issues: { type: "array", items: text },
      seedIssues: { type: "boolean", description: "Save issue picks only when the account has no saved picks." },
    },
  },
  PreferenceResult: objectSchema(["version", "preferences"], {
    version: schema("ApiVersion"),
    preferences: { type: "object", required: ["geography", "issues"], properties: { geography: schema("Geography"), issues: { type: "array", nullable: true, items: text } } },
  }),
  Error: objectSchema(["error"], {
    error: { type: "string", enum: ["unauthorized", "not_found", "unavailable"] },
  }),
  ErrorMessage: objectSchema(["error", "message"], {
    error: { type: "string", enum: ["bad_request"] },
    message: text,
    code: { type: "string", enum: ["timeout", "model_unavailable", "incomplete"], description: "Optional on Ask 503. `timeout`, `model_unavailable`, or\n`incomplete`. Omitted when chat is disabled or records cannot be read.\n" },
  }),
  FederalOffice: { type: "string", enum: ["president", "senate", "house"] },
  Race: objectSchema(["raceId", "office", "cycle", "state", "district", "title", "jurisdiction", "sourceUrl", "updatedAt"], {
    raceId: text,
    office: schema("FederalOffice"),
    cycle: { type: "integer", nullable: true, description: "Election year as reported on the filing." },
    state: { type: "string", nullable: true, description: "Postal state for Senate and House. Null for President." },
    district: { type: "string", nullable: true, description: docs.district },
    title: text,
    jurisdiction: text,
    sourceUrl: nullableUri,
    updatedAt: { type: "string", nullable: true, description: "ISO-8601 time this system last wrote the row. Null on a ballot stub." },
    empty: { type: "boolean", description: "True when this contest is on the cycle ballot and no Form 2 race\nis stored. Omitted on stored races. The candidate list for that\n`raceId` is empty. Coverage does not count the row in\n`districtsWithFilings`.\n" },
    hasCandidates: { type: "boolean", description: "False for an empty stub or a joined candidate list of length 0.\nTrue for a stored Form 2 race row. Map fill uses the same rule\nas `districtsWithFilings`. Not written to DynamoDB.\n" },
  }),
  Candidate: objectSchema(["candidateId", "raceId", "displayName", "nameAsFiled", "office", "partyAffiliation", "partyCode", "partyLabel", "fecCandidateId", "sourceUrl", "sourceLoadedAt", "updatedAt", "alternateFilings", "filings", "writeIn", "multiFiling", "multiFilingNote"], {
    candidateId: text,
    raceId: text,
    displayName: text,
    nameAsFiled: nullableText,
    office: schema("FederalOffice"),
    partyAffiliation: { type: "string", nullable: true, description: "Party code as reported on the filing. Same value as partyCode. Not an endorsement." },
    partyCode: { type: "string", nullable: true, description: "Uppercase FEC party code. Null when the filing left affiliation blank." },
    partyLabel: { type: "string", description: "Readable label for partyCode, such as Democratic or Write-in. Unknown codes stay as stored. Not an endorsement." },
    fecCandidateId: nullableText,
    sourceUrl: nullableUri,
    sourceLoadedAt: { type: "string", nullable: true, description: "Normalized FEC load timestamp of the filing that last updated this row." },
    updatedAt: nullableText,
    alternateFilings: { type: "array", description: "Other FEC candidate ids for the same normalized name on this race. Empty when this row is the only filing. Race lists include them. A direct candidate lookup is the stored row and leaves this empty.", items: { type: "object", required: ["candidateId", "fecCandidateId", "partyAffiliation", "partyCode", "partyLabel", "sourceUrl"], properties: { candidateId: text, fecCandidateId: nullableText, partyAffiliation: nullableText, partyCode: nullableText, partyLabel: text, sourceUrl: nullableUri } } },
    filings: { type: "array", description: "Every FEC filing for this person in the state and year, including\nthis row and other offices. The row stays in the response when\nthis list covers more than one contest.\n", items: { type: "object", required: ["fecId", "office", "state", "raceId", "writeIn", "candidateId"], properties: { fecId: text, office: { type: "string", enum: ["senate", "house", "president"] }, state: nullableText, district: nullableText, raceId: text, writeIn: { type: "boolean" }, candidateId: text } } },
    writeIn: { type: "boolean", description: "True when any filing in `filings` is a write-in (W or WRI)." },
    multiFiling: { type: "boolean", description: "True when `filings` lists more than one FEC id or contest." },
    multiFilingNote: { type: "string", nullable: true, description: "Short note when the same person has more than one FEC id on this race. Each party is named once, with the FEC ids that reported it. Null for a single filing." },
  }),
  Filing: objectSchema(["filingId", "candidateId", "raceId", "formType", "fecFilingId", "imageNumber", "filedAt", "fecLoadTimestamp", "sourceUrl", "retrievedAt", "updatedAt"], {
    filingId: text,
    candidateId: text,
    raceId: text,
    formType: { type: "string", enum: ["F2"] },
    fecFilingId: nullableText,
    imageNumber: nullableText,
    filedAt: { type: "string", nullable: true, description: "Submission time when a source provides one. The efile Form 2 feed leaves this null." },
    fecLoadTimestamp: { type: "string", nullable: true, description: "Normalized FEC load timestamp, YYYY-MM-DD HH:MM:SS." },
    sourceUrl: nullableUri,
    retrievedAt: nullableText,
    updatedAt: nullableText,
  }),
  IngestWatermark: objectSchema(["source", "lastLoadTimestamp", "lastRunAt", "lastStatus", "lastError", "pagesFetched", "filingsUpserted", "skipped", "updatedAt"], {
    source: { type: "string", enum: ["fec-efile-form2"] },
    lastLoadTimestamp: { type: "string", nullable: true, description: "Inclusive lower bound already safe to re-read on the FEC API." },
    lastRunAt: nullableText,
    lastStatus: { type: "string", enum: ["running", "success", "error"] },
    lastError: nullableText,
    pagesFetched: { type: "integer" },
    filingsUpserted: { type: "integer" },
    skipped: { type: "integer" },
    updatedAt: { type: "string", description: "ISO-8601 time this system last wrote the cursor." },
  }),
  RaceList: {
    type: "object",
    required: ["version", "cycles", "races", "nextCursor", "refreshedAt"],
    description: "Race index. The same schema is the state payload when `state` is set.\n`refreshedAt` is the page-level data-refreshed value.\n",
    properties: {
      version: schema("ApiVersion"),
      cycles: { type: "array", items: { type: "integer" } },
      races: { type: "array", items: schema("Race") },
      nextCursor: nullableText,
      refreshedAt: { type: "string", nullable: true, format: "date-time", description: "ISO-8601 ingest cursor write time (`watermark.updatedAt`), or null.\nPage-level data-refreshed banner for the race index and for a state\nfilter on this route. Same value as `coverage.refreshedAt`.\n" },
      coverage: schema("Coverage"),
    },
  },
  RaceDetail: objectSchema(["version", "race", "candidates", "refreshedAt"], {
    version: schema("ApiVersion"),
    race: schema("Race"),
    refreshedAt: { type: "string", nullable: true, format: "date-time", description: "ISO-8601 ingest cursor write time (`watermark.updatedAt`), or null.\nPage-level data-refreshed banner for this race. Same value as\n`coverage.refreshedAt`.\n" },
    candidates: { type: "array", description: "Alphabetical by display name. Party is not a sort key. Placeholder n/a names are omitted. Rows that share a normalized name on this race collapse to one display row. multiFilingNote names each party once and lists the other FEC ids. alternateFilings keeps those source links.", items: schema("Candidate") },
    coverage: schema("Coverage"),
  }),
  CandidateDetail: objectSchema(["version", "candidate", "race"], {
    version: schema("ApiVersion"),
    candidate: schema("Candidate"),
    race: { allOf: [schema("Race")], nullable: true },
  }),
  FilingList: objectSchema(["version", "candidate", "filings"], {
    version: schema("ApiVersion"),
    candidate: schema("Candidate"),
    filings: { type: "array", items: schema("Filing") },
  }),
  Freshness: objectSchema(["version", "watermark"], {
    version: schema("ApiVersion"),
    watermark: { allOf: [schema("IngestWatermark")], nullable: true },
    scope: { type: "string", enum: ["fec-efile-form2"] },
    filingsSoFarOnly: { type: "boolean", description: "True. The product stores electronic Form 2 filings, not a full ballot." },
    scopeNote: text,
    refreshedAt: { type: "string", nullable: true, format: "date-time", description: "ISO-8601 time the ingest cursor was last written. Null when watermark\nis null. Same field the race index, state filter, and race detail\nexpose at the top level.\n" },
  }),
  Coverage: {
    type: "object",
    required: ["scope", "filingsSoFarOnly", "scopeNote", "refreshedAt", "house"],
    description: "Plain scoreboard fields. Frontend reads `filingsSoFarOnly`,\n`refreshedAt`, and `house[].districtsWithFilings` /\n`districtsTotal`. There is no per-race `candidateCount` and no\nparty breakdown.\n",
    properties: {
      scope: { type: "string", enum: ["fec-efile-form2"] },
      filingsSoFarOnly: { type: "boolean" },
      scopeNote: text,
      refreshedAt: { type: "string", nullable: true, format: "date-time", description: "Same ISO-8601 ingest cursor time as the parent payload's top-level\n`refreshedAt`. Null when no cursor is stored.\n" },
      house: { type: "array", description: docs.house, items: { type: "object", required: ["cycle", "state", "districtsWithFilings", "districtsTotal"], properties: { cycle: { type: "integer" }, state: nullableText, districtsWithFilings: { type: "integer" }, districtsTotal: { type: "integer" } } } },
    },
  },
  ChatRequest: objectSchema(["message"], {
    message: { type: "string", minLength: 1, maxLength: 2000 },
    raceId: text,
    candidateId: text,
    cycle: { type: "integer", minimum: 1980, maximum: 2100 },
    year: { type: "integer", minimum: 1980, maximum: 2100, description: "Alias of `cycle`. The page URL uses `year`. When both are\nset they must be equal. A `raceId` year prefix must match.\n" },
    state: { type: "string", description: "Optional two-letter USPS postal code from the page, such as `KY`.\nOmit the field when the page has no state. When set, Ask uses it\nand does not ask which state.\n", pattern: "^[A-Za-z]{2}$", example: "KY" },
    zip: { type: "string", description: "Optional five-digit ZIP from the page, such as `40202`.\nZIP+4 is accepted and stored as the first five digits.\nWhen set without `state`, the server resolves the ZIP and does\nnot ask which state.\n", example: "40202" },
    threadId: { type: "string", description: "Client correlation id. The server does not store turns." },
  }),
  ChatSource: objectSchema(["title", "url", "as_of"], {
    title: { type: "string", description: "Human label, such as a race title or \"FEC Form 2 — Candidate Name\".\nNot a race id, candidate id, or filing key.\n" },
    url: text,
    as_of: { type: "string", description: "Stored timestamp, or unknown when the row has none." },
  }),
  ChatResponse: objectSchema(["answer_markdown", "sources", "refused"], {
    answer_markdown: text,
    sources: { type: "array", items: schema("ChatSource") },
    refused: { type: "boolean", description: "Soft refusal. The HTTP status stays 200." },
    mode: { type: "string", enum: ["factual", "alignment"], description: "factual is filings and races. alignment is an explicit viewpoint\nquestion. The page can show a disclaimer when mode is alignment.\nAlignment does not recommend a vote. If the table has no position\nor vote fields, the answer says so.\n" },
    refreshedAt: { type: "string", nullable: true, format: "date-time", description: "ISO-8601 ingest cursor write time when this answer read it.\nSame value as race, state, and index `refreshedAt`. Null when no\ncursor is stored. Omitted for refusals that do not read the table.\n" },
    threadId: text,
  }),
  ZipLookup: objectSchema(["version", "zip", "year", "state", "districts", "senateRaceId", "raceIds", "races"], {
    version: schema("ApiVersion"),
    zip: { type: "string", description: "Five-digit ZIP that was looked up.", example: "40502" },
    year: { type: "integer", description: "Election year from `year` or its `cycle` alias.", example: 2026 },
    state: { type: "string", description: "Postal state or territory that contains the ZCTA.", example: "KY" },
    districts: { type: "array", description: "Every House district the ZCTA overlaps in that state, district\ncode ascending. `00` is at-large, including delegate districts.\nCodes are zero-padded, the same convention as the Frontend map\njoin on the race list.\n", items: { type: "object", required: ["district", "raceId"], properties: { district: { type: "string", example: "06" }, raceId: { type: "string", example: "2026-house-KY-06" } } } },
    senateRaceId: { type: "string", nullable: true, description: "`{year}-senate-{state}` for the 50 states. Null for the\nDistrict of Columbia and territories, which have no Senate seat.\nThe id is returned even when no Form 2 row is stored.\n", example: "2026-senate-KY" },
    raceIds: { type: "array", description: "Senate id first when the state has a Senate seat, then House\nids in district order. Listed even when DynamoDB has no row.\n", items: text },
    races: { type: "array", description: "Stored race rows for `raceIds`, same objects as the race index,\nin the same order. Ids with no stored row are omitted.\n", items: schema("Race") },
  }),
};
