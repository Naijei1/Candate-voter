import { schema, schemas } from "./openapi-schemas";
import docs from "../../content/openapi-descriptions.json";

type Fields = Record<string, unknown>;

const param = (name: string) => ({ $ref: "#/components/parameters/" + name });
const response = (name: string) => ({ $ref: "#/components/responses/" + name });

function jsonResponse(description: string, name: string, extra: Fields = {}) {
  return { description, content: { "application/json": { schema: schema(name), ...extra } } };
}

function op(tag: string, summary: string, fields: Fields) {
  return { tags: [tag], summary, ...fields };
}

const accountSecurity = [{ cognitoBearer: [] }, { sessionCookie: [] }];

function account(summary: string, result: string, input?: string, limited = false) {
  const requestBody = input && { required: true, content: { "application/json": { schema: schema(input) } } };
  return op("account", summary, {
    security: accountSecurity,
    ...(requestBody && { requestBody }),
    responses: {
      200: jsonResponse("Account response", result),
      ...(input && { 400: response("BadRequest") }),
      401: response("Unauthorized"),
      ...(limited && { 409: jsonResponse("You can follow up to 100 races and candidates.", "ErrorMessage") }),
      503: response("Unavailable"),
    },
  });
}

function detail(operationId: string, summary: string, success: string, result: string, description?: string) {
  const race = operationId === "getRace";
  return {
    get: op(race ? "races" : "candidates", summary, {
      operationId,
      ...(description && { description }),
      parameters: [param(race ? "raceId" : "candidateId")],
      responses: {
        200: jsonResponse(success, result),
        401: response("Unauthorized"),
        404: response("NotFound"),
        503: response("Unavailable"),
      },
    }),
  };
}

const readErrors = { 401: response("Unauthorized"), 503: response("Unavailable") };

const paths = {
  "/api/v1/me/follows": {
    get: account("List followed races and candidates", "FollowList"),
    put: account("Follow a target", "WriteResult", "FollowTarget", true),
    delete: account("Unfollow a target", "WriteResult", "FollowTarget"),
  },
  "/api/v1/me/preferences": {
    get: account("Read saved geography and issues", "PreferenceResult"),
    put: account("Save geography or issues", "PreferenceResult", "PreferenceInput"),
  },
  "/api/v1/races": {
    get: op("races", "List stored federal races", {
      operationId: "listRaces",
      description: docs.listRaces,
      parameters: [param("cycle"), param("year"), param("state"), param("office"), param("limit"), param("cursor")],
      responses: {
        200: jsonResponse("A page of races", "RaceList", { example: { version: 1, cycles: [2026], nextCursor: null, races: [{ raceId: "2026-senate-CA", office: "senate", cycle: 2026, state: "CA", district: null, title: "U.S. Senate, California", jurisdiction: "California", sourceUrl: "https://www.fec.gov/data/elections/senate/CA/2026/", updatedAt: "2026-10-26T05:00:00.000Z" }], refreshedAt: "2026-10-26T05:00:00.000Z" } }),
        400: response("BadRequest"),
        ...readErrors,
      },
    }),
  },
  "/api/v1/races/{raceId}": detail("getRace", "Get one race and its candidates",
    "The race and candidates stored for it", "RaceDetail", docs.getRace),
  "/api/v1/candidates/{candidateId}": detail("getCandidate", "Get one candidate and the race the filing named",
    "The candidate. `race` is null when that race row is missing.", "CandidateDetail"),
  "/api/v1/candidates/{candidateId}/filings": detail("listCandidateFilings", "List Form 2 filings for one candidate",
    "The candidate and stored Form 2 filings", "FilingList",
    "Newest FEC load timestamp first. This order is chronology, not a ranking."),
  "/api/v1/freshness": {
    get: op("freshness", "Ingest watermark for fec-efile-form2", {
      operationId: "getFreshness",
      description: docs.getFreshness,
      responses: {
        200: jsonResponse("The stored ingest cursor", "Freshness", { example: { version: 1, watermark: { source: "fec-efile-form2", lastLoadTimestamp: "2026-10-26 04:12:03", lastRunAt: "2026-10-26T05:00:00.000Z", lastStatus: "success", lastError: null, pagesFetched: 3, filingsUpserted: 120, skipped: 2, updatedAt: "2026-10-26T05:00:00.000Z" }, scope: "fec-efile-form2", filingsSoFarOnly: true, scopeNote: "Counts are FEC Form 2 electronic filings stored so far, not a full ballot or a certified candidate list.", refreshedAt: "2026-10-26T05:00:00.000Z" } }),
        ...readErrors,
      },
    }),
  },
  "/api/v1/lookup/zip": {
    get: op("lookup", "Find House districts and the Senate race for a ZIP code", {
      operationId: "lookupZip",
      description: docs.lookupZip,
      parameters: [param("zip"), param("year"), { name: "cycle", in: "query", required: false, description: "Alias of `year`. When both are set they must be equal.", schema: { type: "integer", minimum: 1980, maximum: 2100, example: 2026 } }],
      responses: {
        200: jsonResponse("State, House districts, and Senate race id for the ZIP", "ZipLookup", { example: { version: 1, zip: "40502", year: 2026, state: "KY", districts: [{ district: "06", raceId: "2026-house-KY-06" }], senateRaceId: "2026-senate-KY", raceIds: ["2026-senate-KY", "2026-house-KY-06"], races: [] } }),
        400: jsonResponse("ZIP is not five digits, or year or cycle is invalid", "ErrorMessage", { examples: { invalidZip: { value: { error: "bad_request", code: "invalid_zip", message: "zip must be a 5-digit ZIP code" } }, badYear: { value: { error: "bad_request", message: "year must be an integer from 1980 to 2100" } } } }),
        401: response("Unauthorized"),
        404: jsonResponse("Census has no congressional district for that ZIP", "ErrorMessage", { example: { error: "not_found", code: "zip_not_found", message: "No congressional district is published for that ZIP" } }),
        503: response("Unavailable"),
      },
    }),
  },
  "/api/chat": {
    post: op("chat", "Buffered browser chat over stored records", {
      operationId: "postChat",
      security: [],
      description: docs.postChat,
      requestBody: { required: true, content: { "application/json": { schema: schema("ChatRequest"), example: { message: "Which Senate races are stored for California in 2026?", cycle: 2026 } } } },
      responses: {
        200: jsonResponse("A grounded answer, or a refusal that is still a success", "ChatResponse", { example: { answer_markdown: "California has a Senate race stored for 2026.", sources: [{ title: "U.S. Senate, California", url: "https://voter.naijei.com/races/2026-senate-CA", as_of: "2026-10-26T05:00:00.000Z" }], refused: false, mode: "factual", threadId: "4f1c0b7e-6a2d-4c1a-9d0e-2b6a9c8d7e11" } }),
        400: jsonResponse("The JSON body is missing or invalid", "ErrorMessage", { example: { error: "bad_request", message: "message must be a string from 1 to 2000 characters" } }),
        429: response("RateLimited"),
        503: jsonResponse(docs.chatUnavailable, "ErrorMessage", { example: { error: "unavailable", code: "timeout", message: "The answer took too long. Try a narrower question." } }),
      },
    }),
  },
};

const securitySchemes = {
  cognitoBearer: { type: "http", scheme: "bearer", bearerFormat: "JWT", description: "Cognito ID or access token for the configured app client." },
  sessionCookie: { type: "apiKey", in: "cookie", name: "candate_id", description: "Existing web session. Cookie-authenticated writes require a same-origin Origin header." },
  bearerAuth: { type: "http", scheme: "bearer", description: "`Authorization: Bearer YOUR_API_KEY`. The placeholder is not a key.\n" },
  apiKeyHeader: { type: "apiKey", in: "header", name: "X-Api-Key", description: "`X-Api-Key: YOUR_API_KEY`. Send this header or the Bearer header.\nWhen both are sent, both must match.\n" },
};

const parameters = {
  cycle: { name: "cycle", in: "query", required: false, description: "Election year on the filing. `year` is an alias. When both are\nset they must be equal. Omit both to use the public index window.\n", schema: { type: "integer", minimum: 1980, maximum: 2100, example: 2026 } },
  state: { name: "state", in: "query", required: false, description: "Postal state or territory. President races have a null state.", schema: { type: "string", minLength: 2, maxLength: 2, example: "CA" } },
  office: { name: "office", in: "query", required: false, schema: { type: "string", enum: ["president", "senate", "house"] } },
  limit: { name: "limit", in: "query", required: false, description: "Page size. Default 100. Maximum 100.", schema: { type: "integer", minimum: 1, maximum: 100, default: 100 } },
  cursor: { name: "cursor", in: "query", required: false, description: "`raceId` of the last race on the previous page.", schema: { type: "string", maxLength: 128 } },
  zip: { name: "zip", in: "query", required: true, description: "Five-digit USPS ZIP. A ZIP+4 value uses the first five digits.", schema: { type: "string", pattern: "^\\d{5}(-\\d{4})?$", example: "40502" } },
  year: { name: "year", in: "query", required: false, description: "Election year. Alias of `cycle` on race lists and ZIP lookup.\nThe race id prefix must be this year. When both are set they\nmust be equal.\n", schema: { type: "integer", minimum: 1980, maximum: 2100, example: 2026 } },
  raceId: { name: "raceId", in: "path", required: true, description: "`2028-president`, `2026-senate-CA`, or `2026-house-CA-07`.\nHouse district codes are zero-padded. `00` is at-large\n(`2026-house-WY-00`), not district `AL` and not `01`.\nSee Frontend map join on `GET /api/v1/races`.\n", schema: { type: "string", example: "2026-senate-CA" } },
  candidateId: { name: "candidateId", in: "path", required: true, description: "FEC candidate id, or `file-<file_number>` when the filing had none.", schema: { type: "string", example: "S0CA00123" } },
};

const responses = {
  BadRequest: { description: "A query parameter is invalid", content: { "application/json": { schema: schema("ErrorMessage"), example: { error: "bad_request", message: "office must be president, senate, or house" } } } },
  Unauthorized: { description: "The API key is missing or does not match", headers: { "WWW-Authenticate": { schema: { type: "string" }, description: "Bearer realm=\"candate\"" } }, content: { "application/json": { schema: schema("Error"), example: { error: "unauthorized" } } } },
  NotFound: { description: "No stored record for that id", content: { "application/json": { schema: schema("Error"), example: { error: "not_found" } } } },
  RateLimited: { description: "Too many chat requests from this address", headers: { "Retry-After": { schema: { type: "integer", minimum: 1 }, description: "Seconds to wait before retrying." } }, content: { "application/json": { schema: schema("ErrorMessage"), example: { error: "rate_limited", message: "Too many chat requests. Try again later." } } } },
  Unavailable: { description: "The table read failed", content: { "application/json": { schema: schema("Error"), example: { error: "unavailable" } } } },
};

const info = { title: "THE VOTE API", version: "1.5.0", description: docs.info };
const security = [{ bearerAuth: [] }, { apiKeyHeader: [] }];
const tags = [{ name: "races" }, { name: "candidates" }, { name: "freshness" }, { name: "lookup" }, { name: "chat" }, { name: "account" }];

function entries(group: Fields, indent = ""): string[] {
  return Object.entries(group).flatMap(([name, value]) => {
    const key = indent + (/^\d+$/.test(name) ? JSON.stringify(name) : name) + ":";
    if (value && typeof value === "object" && !Array.isArray(value) && Object.keys(value).length) {
      return [key, ...entries(value as Fields, indent + "  ")];
    }
    if (name === "required" && Array.isArray(value)) return [key + " [" + value.join(", ") + "]"];
    if (name === "operationId") return [key + " " + value];
    return [key + " " + JSON.stringify(value)];
  });
}

const contract = entries({
  security, tags, paths,
  components: { securitySchemes, parameters, responses, schemas },
}).join("\n");

export function openApiDocument(serverUrl: string): string {
  return [
    "openapi: 3.0.3",
    "info: " + JSON.stringify(info),
    "servers:",
    "  - url: " + serverUrl,
    "    description: This host",
    contract,
    "",
  ].join("\n");
}
