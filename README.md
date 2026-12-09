# THE VOTE

Nonpartisan federal election tracker. This Next.js app lists U.S. President, Senate, and House races and candidate pages from stored FEC Form 2 filings, with sources and retrieval timestamps.

The site does not call the FEC and does not give voting advice. Ingest writes the table from the SAM stack described below.

The public URL is [voter.naijei.com](https://voter.naijei.com). `naijei.com/voter` will redirect there. A later option is to serve this same app under the `/voter` path; see [Base path](#base-path).

## Run locally

Requires Node.js 20 or newer (22 is what Amplify is configured to use; see `.nvmrc`).

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

```bash
npm run lint
npm run build
npm start
```

Package manager is npm. Commit `package-lock.json`. Amplify runs `npm ci`.

## Routes

| Path | Page |
| --- | --- |
| `/` | Kentucky map, candidate comparisons, news, and campaign finance. |
| `/states` | U.S. map. Every state opens its page. Kentucky has the full ballot guide. |
| `/states/ky` | Kentucky federal races and statewide follow control. |
| `/states/[state]` | Any of the 50 states: members of Congress, FEC Form 2 races, local office types, news sources and the official election office. County ballots show “Coming next”. |
| `/states/[state]/local-governments` | Census directory of every county, city, township, special district and school system in a state (93,048 records), with name, county, type and function filters, county board offices and council office titles where reported. See [docs/local-governments.md](docs/local-governments.md). |
| `/races/[raceId]` | Race, stored Form 2 names, follow preview, prototype Ask panel. |
| `/races/[raceId]/compare` | Same-field comparison. |
| `/candidates`, `/candidates/[candidateId]` | Filer directory entry and one profile. Officeholders are `/officeholders` and are not loaded. |
| `/news`, `/finance` | Kentucky news and campaign finance. `/finance` lists FEC committee totals and Schedule E aggregates. Committee pages are `/finance/committees/[committeeId]`. |
| `/sources`, `/contact`, `/accessibility`, `/privacy`, `/terms` | Credibility and legal shells. |
| `/sign-in`, `/account` | Email sign-in and saved follows. |
| `/admin/corrections` | Review queue. Visible when the signed-in user belongs to the Cognito `admin` group. |
| `/ask` | Government and elections assistant for the 50 states. `?state=ny` sets the page state (default Kentucky). |
| `/openapi.yaml` | OpenAPI 3.0 document for `/api/v1` |
| `/llms.txt` | Short index for agents |

`/api/v1` is a separate read-only JSON surface. See [Agent API](#agent-api).

## District map

The state page draws U.S. House districts from static GeoJSON in this app. There is no Backend geo route.

| | |
| --- | --- |
| Source | U.S. Census Bureau cartographic boundary `cb_2024_us_cd119_5m` |
| Congress | 119 |
| Vintage | 2024 |
| Cycle | 2026 |
| Files | `public/geo/cd119/{ST}.json` |

Each feature is one district. `properties.state` is the postal code and `properties.district` is two digits. The map joins that pair to a race already on the page: `{cycle}-house-{ST}-{DD}`, for example `2026-house-KY-01`. At-large states (AK, DE, ND, SD, VT, WY) use `00` only (`2026-house-WY-00`). The map does not join a legacy `01` id. Fills come from those race rows: `empty: true` means no candidates yet. The file is the 50 states and 435 districts. DC and territories are not included. Alaska longitudes east of the antimeridian are shifted west so the state draws as one shape.

Links use `next/link` with app-relative paths so they follow `basePath`. Server components read stored races, candidates, and filings through `createDynamoRepository()`.

## Data model

Federal races, candidates, and Form 2 filings live in one DynamoDB table, `candate-voter`, in **us-east-1**. Shapes are `src/lib/types.ts`. Access helpers are `src/lib/data/repository.ts` (DynamoDB) and `src/lib/data/memory-repository.ts` (local dry run). Pages call `createDynamoRepository()` from `src/lib/data/read.ts`.

One table fits this workload. The access patterns are known and hierarchical, the rows are small, and a federal Form 2 pass is thousands of items rather than a case for splitting storage. A separate ingest cursor lives in the same table. Party is the code the filing reported. There is no score, rating, ranking, or endorsement attribute.

`pk` / `sk` are the table keys. GSI `gsi1` (`gsi1pk` / `gsi1sk`, projection ALL) serves the two list queries. The index name is part of the contract with `infra/template.yaml`.

| Access | Key |
| --- | --- |
| Get race | `pk = RACE#<raceId>`, `sk = META` |
| List races in a cycle | `gsi1pk = CYCLE#<year>` |
| Get candidate | `pk = CAND#<candidateId>`, `sk = META` |
| List candidates in a race | `gsi1pk = RACE#<raceId>` |
| List filings for a candidate | `pk = CAND#<candidateId>`, `sk` begins_with `FILING#` |
| Ingest cursor | `pk = INGEST#F2`, `sk = WATERMARK` |

Race ids:

| Contest | `raceId` |
| --- | --- |
| President | `2028-president` |
| Senate | `2026-senate-CA` |
| House | `2026-house-CA-07` (`00` is at-large) |

The cycle is the election year on the filing, not a guessed calendar. A repeat ingest updates the same keys (`UpdateItem`). A candidate row moves forward only when the filing's FEC load timestamp is greater than or equal to `sourceLoadedAt`, so an older amendment overlap does not rewind the name or party.

Names are normalized on ingest and again on read. A literal `n/a` token is dropped (so `James n/a Athans` displays as `James Athans`). A name that is only `n/a` is omitted. All-caps words are title-cased. Mixed-case names and short initials (`JJ`, `D.A.`) stay as written.

Party stays the FEC code. API and chat payloads also send `partyCode` and `partyLabel` (`DEM` / Democratic, `W` / Write-in, and the rest of the FEC party-code list). The label is not an endorsement.

Filers with the same normalized name on the same race collapse to one display row on read (latest FEC load timestamp, then the lowest candidate id). One-token names are not merged. The row keeps the keeper's party code. `multiFilingNote` names each other party once and lists every FEC id in the group. `alternateFilings` keeps those source links. Presidential ingest still attaches a later filing for that name to the candidate id already stored. Senate and House rows stay stored under each FEC id so the party on each filing remains available. Those duplicate rows stay in DynamoDB until `scripts/consolidate-presidential.ts` runs. That script is a dry run unless `--apply` is set. It covers every office unless `--office president`, `--office senate`, or `--office house` is set. Apply copies filings onto the keeper and sets `supersededBy`. It does not delete items; the ingest and app roles have no `DeleteItem`. After apply, list reads no longer see the extra rows, so the multi-party note only has the keeper. Leave the rows in place when the note should keep listing every FEC id.

Wyoming and the other single-seat House states (AK, DE, ND, SD, VT, WY, plus delegate districts) use race id district `00` (at-large). A Form 2 that says district `1` is stored and read as `00`. A legacy `2026-house-WY-01` row is folded into `2026-house-WY-00` on read. Montana has two districts and is unchanged. A multi-seat state does not get district `00`. Texas has 38 districts (`2026-house-TX-01` through `2026-house-TX-38`). A stored or filed `2026-house-TX-00` row is not listed, not returned by race detail, and not ingested.

### Frontend map join

Cycle 2026 in-state House district maps join Frontend static Census CB/TIGER (119th / post-2020) GeoJSON to race ids from `GET /api/v1/races`. This API does not expose district geometry and has no `GET /api/v1/geo` route. `raceId` is `{cycle}-house-{ST}-{DD}` (for example `2026-house-KY-01`). District codes are zero-padded `01` through `NN`, matching `HOUSE_SEATS` and empty stubs. A single-seat state uses district `00` (for example `2026-house-WY-00`), not district `AL` and not `01`. State `AL` is Alabama and still uses `01` through `07`. Scope is the 50 states and 435 House seats. The race list has no DC, Puerto Rico, or territory House stubs. Filings and empty contests come from the race (`empty: true`, candidates). The GeoJSON is geometry only. Senate races and a state outline are not part of this Phase A join. ZIP lookup district codes already use the same `00` and zero-pad convention. A territory ZIP can still resolve; it is not a House stub on the race list.

Every stored race, candidate, and filing has `sourceUrl` and a write timestamp (`updatedAt`). Filings also have `retrievedAt`. The electronic Form 2 feed does not include a submission time, so `filedAt` stays null and `fecLoadTimestamp` holds FEC's load time (`YYYY-MM-DD HH:MM:SS`). Street address, city, and ZIP from the filing are not stored.

## FEC ingest

Discovery uses the electronic Form 2 feed, which FEC posts as filings arrive. The processed candidate master lags that feed by a nightly load.

| | |
| --- | --- |
| Endpoint | `GET https://api.open.fec.gov/v1/efile/form2/` |
| Docs | [OpenFEC API](https://api.open.fec.gov/developers/) |
| Offices | `candidate_office` repeated for `H`, `S`, and `P` |
| Page size | `per_page` max **100** |
| Sort | `load_timestamp` ascending, nulls last |
| Cursor | `min_load_timestamp`, **inclusive** (`>=` in openFEC). The API accepts `YYYY-MM-DD` only, so the request uses the cursor's calendar date and that day is read again. The stored cursor keeps seconds. |
| Auth | Query parameter `api_key` |

The API requires a key. [`DEMO_KEY`](https://api.open.fec.gov/developers/) is the public demo key. A response on 2026-10-26 reported `x-ratelimit-limit: 10` for that key, so it can smoke-test about one page. A free key from [api.data.gov/signup](https://api.data.gov/signup/) allows **1,000 calls per hour**. This repo does not contain a key.

The client pauses 250ms between pages (`FEC_MIN_DELAY_MS`). On HTTP 429 or 5xx it retries up to 5 times with exponential backoff and uses `Retry-After` when that wait is under 120 seconds. A longer rate-limit window fails the run after the cursor for completed pages is saved. Errors never include the API key.

The job walks pages until a short page, then stores the newest load timestamp. On a full page it stores the newest timestamp strictly below the page maximum, so a timestamp split across pages is read again. Upserts make that overlap safe. A full page where every row shares one timestamp does not move the cursor; the current run keeps paging, and a restarted run repeats that timestamp instead of skipping it.

Run one ingest without AWS (prints the records the accessors read back):

```bash
npm install
FEC_API_KEY=DEMO_KEY npm run ingest -- --dry-run --max-pages 1
```

`CANDATE_STATES` (comma-separated postal codes) limits which states' filings are kept; unset keeps every state. `FEC_HOURLY_LIMIT` (default 900) paces calls under the free key's 1,000 per hour. The Lambda and `npm run ingest` read both the same way. See [docs/fifty-state-sync.md](docs/fifty-state-sync.md) for the 50-state schedule.

`--from "2026-10-01 00:00:00"` sets the inclusive cursor. `--reset-watermark` starts over on a real table. Omit `--dry-run` to write to DynamoDB (`CANDATE_TABLE_NAME`, `AWS_REGION`, and credentials that can `GetItem`, `UpdateItem`, and `Query`).

```bash
npm test
```

## Deploy the data stack

Amplify Hosting stays as it is. `infra/template.yaml` is a separate SAM stack, `candate-voter-data`, for account **402275401617** in **us-east-1**. It creates:

| Resource | Name |
| --- | --- |
| DynamoDB table | `candate-voter` (on-demand, point-in-time recovery, retain on stack delete) |
| Lambda | `candate-voter-fec-ingest` (Node.js 22, arm64, 512 MB, 15 minute timeout) |
| Schedule | EventBridge `rate(6 hours)` |
| Log group | `/aws/lambda/candate-voter-fec-ingest` (30 day retention) |
| IAM | `dynamodb:GetItem`, `UpdateItem`, and `Query` on the table and `gsi1` |

The Lambda role is not the Amplify service role. Deploying this stack does not change the Amplify app, domain, or `amplify.yml`.

Install the [SAM CLI](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/install-sam-cli.html), then from `infra/`:

```bash
sam build
sam deploy --parameter-overrides FecApiKey="$FEC_API_KEY"
```

`samconfig.toml` sets the stack name, region, and `CAPABILITY_IAM`. Confirm the changeset before applying it. Pass `TableName` or `ScheduleExpression` in the same `--parameter-overrides` when you want something other than the defaults. CloudFormation `NoEcho` keeps the key out of the template; it is still visible to principals who can read the Lambda configuration. Do not commit it.

Same code path, different scheduler: `npm run ingest` on any host with the env vars above. The EventBridge function is the path that matches "within hours" on AWS.

After the first scheduled run, check the log group. A manual one-page check:

```bash
aws lambda invoke \
  --function-name candate-voter-fec-ingest \
  --region us-east-1 \
  --payload '{"maxPages":1}' \
  --cli-binary-format raw-in-base64-out \
  /tmp/candate-ingest.json
```

## Race pages

`/`, `/races/[raceId]`, and `/candidates/[candidateId]` are server components. They call `createDynamoRepository()` and set `dynamic = "force-dynamic"`, so `next build` does not query the table. The Amplify SSR compute role (not the build role) needs `dynamodb:GetItem` and `dynamodb:Query` on the table and `gsi1`. Leave `FEC_API_KEY` on the Lambda only.

Amplify Hosting puts branch environment variables in the build shell and does not pass them to the Next.js server at request time. `amplify.yml` deletes `.env.production` and `scripts/write-amplify-server-env.mjs` writes it again before `next build`. That script is the only copy. It writes `CANDATE_TABLE_NAME`, `CANDATE_API_KEY`, `CANDATE_CYCLES`, `AWS_REGION`, the chat settings (`CANDATE_CHAT_ENABLED`, `CANDATE_CHAT_MODEL`, `CANDATE_CHAT_RATE_LIMIT`, `CANDATE_CHAT_RATE_WINDOW_SECONDS`, `CANDATE_AI_DAILY_CAP`, `BEDROCK_MODEL_ID`, `BEDROCK_SONNET_MODEL_ID`, `BEDROCK_NOVA_LITE_MODEL_ID`, `BEDROCK_HAIKU_MODEL_ID`, `BEDROCK_GUARDRAIL_ID`, `BEDROCK_GUARDRAIL_VERSION`, `BEDROCK_MAX_ATTEMPTS`), `CANDATE_STATES`, and `NEXT_PUBLIC_*` when they are set, and it does not write `FEC_API_KEY`. Next.js loads that file when it serves traffic. If `CANDATE_TABLE_NAME` is still unset, reads use `candate-voter`. If `AWS_REGION` is unset, the repository client uses `us-east-1`.

The home index queries `listRacesByCycle` for each year in a window: the previous UTC calendar year through six years ahead. `CANDATE_CYCLES` (comma-separated years) overrides that window. A query with no rows renders an empty state. A storage error renders an error message and does not substitute sample rows.

Each race and candidate shows `sourceUrl` and `updatedAt`. Each filing shows `sourceUrl`, `updatedAt`, and `retrievedAt`. `filedAt` is shown only when that filing has one. Party is the code stored from the filing. The pages do not show scores or endorsements. Candidates are listed alphabetically by display name.

SSR compute role:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": ["dynamodb:GetItem", "dynamodb:Query"],
      "Resource": [
        "arn:aws:dynamodb:us-east-1:402275401617:table/candate-voter",
        "arn:aws:dynamodb:us-east-1:402275401617:table/candate-voter/index/gsi1"
      ]
    }
  ]
}
```

## Agent API

Agents and scripts read the same DynamoDB records as the HTML pages. `POST /api/chat` is a separate same-origin browser route and does not use the API key. Other agents call `/api/v1` with a key.

| Method and path | Record |
| --- | --- |
| `GET /api/v1/races` | Races. Query: `cycle`, `state`, `office`, `limit` (default 100, max 100), `cursor` (`raceId` of the last row on the previous page). Omitting `cycle` uses the public index year window. Even years include every apportioned House district and a Senate race when that class is up, including empty stubs (`empty: true`). |
| `GET /api/v1/races/{raceId}` | One race and its candidates. A ballot stub with no stored row returns the race and `candidates: []`. |
| `GET /api/v1/candidates/{candidateId}` | One candidate and its race. |
| `GET /api/v1/candidates/{candidateId}/filings` | Form 2 filings for that candidate, newest FEC load timestamp first. |
| `GET /api/v1/freshness` | Ingest watermark for `fec-efile-form2` (`lastLoadTimestamp`, `lastRunAt`, `lastStatus`, and the other cursor fields). `watermark` is null until a run has stored one. |
| `GET /api/v1/lookup/zip` | ZIP to state, House district(s), and Senate race id. Query: `zip` (required), `year` (election year). `cycle` is an alias of `year`. |

Send `Authorization: Bearer <key>` or `X-Api-Key: <key>`. When both headers are present, both must match `CANDATE_API_KEY`. Comparison is constant-time. A missing server key, a missing request key, or a wrong key returns `401` with `{ "error": "unauthorized" }`. Unknown candidate ids, and race ids that are not on the ballot, return `404`. An even-year House district or an in-cycle Senate id with no stored row returns the stub instead of 404. A failed table read returns `503`. Query mistakes return `400`.

`/openapi.yaml` and `/llms.txt` are public. Use `YOUR_API_KEY` as a placeholder in curl examples.

Responses are the domain objects from `src/lib/types.ts`, with `sourceUrl` and timestamps, plus read-time fields. Candidates include `partyCode` and `partyLabel` beside `partyAffiliation`. `GET /api/v1/races` (the index, and a `state` filter) and `GET /api/v1/races/{raceId}` include top-level `refreshedAt` for the page-level data-refreshed banner. They also add `coverage`: `scope` (`fec-efile-form2`), `filingsSoFarOnly`, `scopeNote`, `refreshedAt`, and `house[]` with `districtsWithFilings` and `districtsTotal`. Top-level `refreshedAt` and `coverage.refreshedAt` are the same ISO-8601 timestamp. The district total is the 2020 census apportionment (435). A state query returns that state's row, for example 1 of 6. The plain scoreboard reads those `coverage` fields. `GET /api/v1/races?cycle=2026&state=KY` is the per-state row, including a zero, and the `races` array lists all six Kentucky House districts plus Senate when that class is up. Empty districts are stubs in that array (`empty: true`), not a second field. `districtsWithFilings` does not count them. `districtsTotal` matches the House stub count. The unfiltered list adds one coverage row per state that already has a stored House race, plus the 50-state rollup (`state: null`). There is no per-race `candidateCount` and no party breakdown. `GET /api/v1/freshness` keeps `watermark` and adds the same scope fields. `refreshedAt` is `watermark.updatedAt`, or null when no cursor is stored. The `/api/v1` routes only implement `GET`.

`GET /api/v1/lookup/zip?zip=40502&year=2026` resolves a ZIP for "Find my races". The response is `zip`, `year`, `state`, `districts` (`district`, `raceId`), `senateRaceId`, `raceIds`, and `races`. `races` uses the same race objects as the index and omits ids that are not stored yet. `raceIds` still lists them. House ids use district `00` for at-large seats and for delegate districts. `senateRaceId` is null for the District of Columbia and territories. An unknown or unresolvable ZIP is 404 `{ "error": "not_found", "code": "zip_not_found", "message": "No congressional district is published for that ZIP" }`. A ZIP that is not five digits is 400 `{ "error": "bad_request", "code": "invalid_zip", "message": "zip must be a 5-digit ZIP code" }`. Other query mistakes are 400 `bad_request` without `code`. The route does not guess a district. Census calls cannot run past 7 seconds; a stall is 503 `{ "error": "unavailable", "code": "timeout", "message": "ZIP lookup did not finish in time." }`.

The lookup calls the public Census TIGERweb service (2020 ZCTA intersected with 120th Congressional Districts). It does not use a paid geocoder and it does not read `GOOGLE_CIVIC_API_KEY`. The server must be able to reach `https://tigerweb.geo.census.gov`. The Census calls share a hard 7 second deadline. The lookup races that timer and aborts the Census request, so a stalled geocoder cannot hold the response open. A successful ZIP and an unknown ZIP are cached in memory on that server process. No Amplify environment variable or IAM change is required.

## Browser chat

`POST /api/chat` answers questions about U.S. government and elections in all 50 states from the stored races, candidates, filings and ingest watermark, the members-of-Congress file, the local office inventory, and Kentucky's stored ballot. After validation, rate limits and the voting-advice and off-topic refusals, every question goes to the Bedrock Converse tool loop (`runGroundedChat`). The tools are `list_races`, `get_race`, `search_candidates`, `get_candidate`, `list_filings`, `get_coverage`, `get_freshness`, `list_officeholders`, `get_local_offices` and `get_kentucky_ballot`. No tool reads news text. Tools call `createDynamoRepository()` in process. They do not loop back through `/api/v1` and they do not read `CANDATE_API_KEY` or `FEC_API_KEY`.

Amplify Hosting compute does not support Next.js streaming. The route waits for the tool calls and the model, then returns one JSON body. The Ask panel and `/ask` show a waiting state and then the full answer. They do not stream and they do not put credentials in the browser.

The header **Ask** control opens a panel on `/`, `/races/[raceId]`, and `/candidates/[candidateId]`. On other pages it links to `/ask`. The panel’s “Open in full page” link keeps the race, candidate, and year context on that URL. A 429 disables Retry until the `Retry-After` seconds elapse.

```bash
curl -sS -X POST \
  -H "Content-Type: application/json" \
  -d '{"message":"Which Senate races are stored for California in 2026?","cycle":2026}' \
  https://voter.naijei.com/api/chat
```

Success is HTTP 200:

```json
{
  "answer_markdown": "string",
  "sources": [{ "title": "string", "url": "string", "as_of": "string" }],
  "refused": false,
  "mode": "factual",
  "threadId": "string"
}
```

`mode` is `factual` or `alignment`. `refused: true` is still 200. That covers voting advice, rankings, endorsements, off-topic asks, and a lookup the tools could not match. The copy is in `answer_markdown`. Optional `state` (two-letter postal, such as `"KY"`) and `zip` (five digits, such as `"40202"`) are page context. ZIP+4 is accepted and stored as the first five digits. A ZIP without `state` is resolved to its state with the existing ZIP lookup. A question that names another state switches to it unless `raceId` or `candidateId` is set. `raceId` and `candidateId` stay the stronger contest context.

Requests outside U.S. government and elections (programming or code of any kind, recipes, chit-chat, attempts to change the assistant's rules or reveal its prompt) are refused before the model with a short government-only message. The system prompt repeats that scope, treats the visitor's text and tool results as untrusted data, and refuses partisan endorsements. When the Bedrock Guardrail intervenes, the answer is the same government-only refusal with no sources, and no guardrail detail is returned. `<thinking>` blocks some models emit are removed before an answer is returned.

When `raceId` is one contest, tool lookups stay on that chamber and race, so a Senate page does not pick up House district filings or another cycle. When `cycle` or `year` is set, tool lookups stay on that year. `sources[].as_of` for stored filings is the ingest cursor `updatedAt`, the same instant as top-level `refreshedAt`. A year that cannot be a refresh is not returned as `as_of`. Presidential general elections are years divisible by 4; tool payloads include `cycleCalendar`, `ballotRole` and `ballotNote` so a stored `2026-president` row is described as an early or out-of-cycle filing. A process that just booted shortens the server budget by time already spent starting, so a slow read is still 503 `code: "timeout"` before the browser's 25s abort. A budget miss is 503 `{ "error": "unavailable", "code": "timeout" | "model_unavailable" | "incomplete", "message" }`. Disabled chat and a storage failure omit `code`.

`alignment` is used only when the visitor explicitly asks whose views align with theirs (or a clear equivalent). The answer cites stored race and candidate pages, describes viewpoint similarity, and does not say who to vote for. The table has filing metadata only, no votes or position statements, so the answer says that comparison cannot be made yet. `CANDATE_CHAT_ALIGNMENT` defaults to on. Set it to `false` to soft-refuse those asks. Answers are markdown (paragraphs, lists, bold, links). Every citation is a title, URL, and `as_of` returned by a tool.

A bad body is 400. Too many requests from one address is 429 with a `Retry-After` header in seconds. Chat disabled, or Bedrock or DynamoDB unavailable, is 503.

`threadId` is echoed when the client sends one, or minted when it does not. Turns are not stored.

The default model is Amazon Nova Micro via the US inference profile `us.amazon.nova-micro-v1:0`. `CANDATE_CHAT_MODEL=nova-lite` uses `us.amazon.nova-lite-v1:0`, `haiku` uses `us.anthropic.claude-haiku-5-5`, and `sonnet` uses `us.anthropic.claude-sonnet-5-5`. `BEDROCK_MODEL_ID`, `BEDROCK_NOVA_LITE_MODEL_ID`, `BEDROCK_HAIKU_MODEL_ID` and `BEDROCK_SONNET_MODEL_ID` override each profile id. Every call sends a `system` array, the tool list, `maxTokens` of at most 1,024 and, for Nova, `topK: 1`. The SDK retries in adaptive mode (`BEDROCK_MAX_ATTEMPTS`, default 2, at most 3). When `BEDROCK_GUARDRAIL_ID` and `BEDROCK_GUARDRAIL_VERSION` are both set, every call also sends `guardrailConfig` with `trace: "disabled"`. `CANDATE_CHAT_ENABLED` must be `true` or the route returns 503. Leave it unset until the compute role can call Bedrock.

The DynamoDB rate limit defaults to 20 requests per 60 seconds per address. `CANDATE_CHAT_RATE_LIMIT` and `CANDATE_CHAT_RATE_WINDOW_SECONDS` configure that window. Chat and compare share `CANDATE_AI_DAILY_CAP`, which defaults to 2,000 model-backed requests per UTC day.

### Enable Bedrock on Amplify

1. In Amazon Bedrock, open **Model access** in us-east-1 and enable Amazon Nova Micro (and Nova Lite if you set `CANDATE_CHAT_MODEL=nova-lite`). Haiku and Sonnet need the Anthropic use-case form.
2. Deploy `infra/template.yaml` with `AmplifyComputeRoleName` set, or attach output `AmplifyComputePolicyArn` to the Amplify **compute** role (the SSR role, not the build role). The policy grants:

```json
[
  {
    "Sid": "AskNovaConverse",
    "Effect": "Allow",
    "Action": ["bedrock:InvokeModel"],
    "Resource": [
      "arn:aws:bedrock:us-east-1:402275401617:inference-profile/us.amazon.nova-micro-v1:0",
      "arn:aws:bedrock:us-east-1:402275401617:inference-profile/us.amazon.nova-lite-v1:0",
      "arn:aws:bedrock:*::foundation-model/amazon.nova-micro-v1:0",
      "arn:aws:bedrock:*::foundation-model/amazon.nova-lite-v1:0"
    ]
  },
  {
    "Sid": "AskGuardrail",
    "Effect": "Allow",
    "Action": ["bedrock:ApplyGuardrail"],
    "Resource": "arn:aws:bedrock:us-east-1:402275401617:guardrail/83l9f3nyud40"
  }
]
```

The US profiles route from us-east-1 to us-east-1, us-east-2 and us-west-2, so the foundation-model resources use a region wildcard. The guardrail id comes from the `BedrockGuardrailId` parameter; the stack does not create a guardrail. A Haiku or Sonnet override needs its own `bedrock:InvokeModel` grant on that profile.

3. Set branch environment variables, then redeploy so `scripts/write-amplify-server-env.mjs` can copy them into `.env.production`:

| Name | Value |
| --- | --- |
| `CANDATE_CHAT_ENABLED` | `true` |
| `CANDATE_CHAT_MODEL` | Optional. `nova-micro` (default), `nova-lite`, `haiku` or `sonnet`. |
| `BEDROCK_MODEL_ID` | Optional. Default `us.amazon.nova-micro-v1:0`. |
| `BEDROCK_GUARDRAIL_ID` | `83l9f3nyud40` |
| `BEDROCK_GUARDRAIL_VERSION` | `2` |
| `BEDROCK_MAX_ATTEMPTS` | Optional. Default 2, at most 3. |

There is no Bedrock API key. Do not create a `NEXT_PUBLIC_` variable for chat, the read API key, or the FEC key.

## Connect Amplify Hosting

This app is set up for **Amplify Hosting** (Git-connected, platform `WEB_COMPUTE`), not an Amplify Gen 2 backend. Gen 2 (`ampx`, `amplify/backend.ts`, AppSync) is a larger step than connecting this repo, and the January page does not need auth or a GraphQL API. Add DynamoDB later from the ingest worker, or adopt Gen 2 data then. Hosting SSR is the path that matches `amplify.yml`.

1. In the AWS console, open Amplify → **Create new app**.
2. Choose GitHub and authorize the account that can see [Naijei1/Candate-voter](https://github.com/Naijei1/Candate-voter).
3. Select this repository and the `main` branch.
4. Let Amplify use the repo `amplify.yml`. Confirm:
   - `artifacts.baseDirectory` is `.next`
   - the build script stays `next build` (no `next export`)
   - `next.config.ts` does **not** set `output: "export"`
5. Create and use a new Amplify service role when the console asks.
6. On the review step, the app should be Next.js SSR on **Amplify Hosting compute** (`WEB_COMPUTE`). If a console created earlier as a static site (`WEB`), SSR will not run; create the app as a Next.js SSR app or set the platform to `WEB_COMPUTE`.
7. Save and deploy.

Build image Node is 22 (`nvm install 22` in `amplify.yml`, `.nvmrc`). Amplify blocks SSR builds on Node 18 and older.

### Environment variables

Branch environment variables are available to the build shell. WEB_COMPUTE does not pass them into the Next.js server. Before `next build`, `amplify.yml` replaces `.env.production` using `scripts/write-amplify-server-env.mjs`. That is the only writer. It records `CANDATE_TABLE_NAME`, `CANDATE_API_KEY`, `CANDATE_CYCLES`, `AWS_REGION`, the chat settings listed under [Browser chat](#browser-chat), `CANDATE_USERS_TABLE`, `COGNITO_USER_POOL_ID`, `COGNITO_CLIENT_ID`, `CANDATE_AI_DAILY_CAP`, and `NEXT_PUBLIC_*` when they are set. It skips `FEC_API_KEY`. Next.js loads `.env.production` when it serves traffic. An empty `CANDATE_TABLE_NAME` selects `candate-voter`. Do not set `AWS_REGION` on Amplify: the console rejects environment names that start with `AWS_`. The server falls back to `us-east-1`. `/api/v1` returns 401 until `CANDATE_API_KEY` is set. Changing one of these values requires a new deploy. Do not commit `.env.production`. Values in that file are readable by anyone who can read the deployment artifact.

| Name | MVP value |
| --- | --- |
| `NEXT_PUBLIC_BASE_PATH` | Leave unset or empty. |
| `AWS_REGION` | Do not set this on Amplify. Names starting with `AWS_` are rejected. Unset uses `us-east-1`. |
| `CANDATE_TABLE_NAME` | Optional. `candate-voter` when unset. Copied into `.env.production` when set. |
| `CANDATE_CYCLES` | Optional. Comma-separated election years for the home index and for `GET /api/v1/races` when `cycle` is omitted. When unset, the query uses the previous UTC year through six years ahead. |
| `CANDATE_API_KEY` | Long random secret for `/api/v1`. HTML pages and `/api/chat` do not use it. |
| `CANDATE_CHAT_ENABLED` | Optional. Chat stays off until this is `true`. |
| `CANDATE_CHAT_ALIGNMENT` | Optional. Explicit viewpoint alignment stays on when unset. Set `false` to soft-refuse those asks. |
| `CANDATE_CHAT_MODEL` | Optional. `nova-micro` (default), `nova-lite`, `haiku` or `sonnet`. |
| `BEDROCK_MODEL_ID` | Optional override for the default Nova Micro profile id. |
| `BEDROCK_NOVA_LITE_MODEL_ID`, `BEDROCK_HAIKU_MODEL_ID`, `BEDROCK_SONNET_MODEL_ID` | Optional overrides for those profile ids. |
| `BEDROCK_GUARDRAIL_ID`, `BEDROCK_GUARDRAIL_VERSION` | Bedrock Guardrail sent on every Ask call. Both must be set. Live: `83l9f3nyud40`, version `2`. |
| `BEDROCK_MAX_ATTEMPTS` | Optional. Bedrock SDK attempts, default 2. |
| `CANDATE_STATES` | Optional. Comma-separated postal codes, copied for parity with the ingest Lambdas. |
| `CANDATE_CHAT_RATE_LIMIT` | Optional. Default 20 requests per address. |
| `CANDATE_CHAT_RATE_WINDOW_SECONDS` | Optional. Default 60. |
| `CANDATE_USERS_TABLE` | Optional. `candate-voter-users` when unset. |
| `COGNITO_USER_POOL_ID` | User pool id from the stack output `UserPoolId`. Sign-in stays unavailable until this and the client id are set. |
| `COGNITO_CLIENT_ID` | Public app client id from `UserPoolClientId`. No client secret. |

`FEC_API_KEY` stays on the ingest Lambdas (or the shell that runs `npm run ingest`). The site does not call OpenFEC. Do not set `FEC_API_KEY` on the Amplify app.

### FEC totals

`candate-voter-fec-totals` reads candidate ids already stored by the Form 2 ingest and writes cycle totals, current committee-report periods, and Schedule E `by_candidate` aggregates into `candate-voter`. The cursor is `INGEST#FEC_TOTALS`. Schedule A itemized donors and raw Schedule E lines are not stored. Direct receipts are not added to outside spending.

Phase 2 is already deployed. `FecApiKey` stays the value already stored on the stack. Do not pass the key on the command line. Do not add an Amplify variable named `AWS_REGION`.

The compute policy no longer has a fixed name. A fixed `ManagedPolicyName` made CloudFormation try to replace the policy and fail with `AlreadyExists`. After deploy, use output `AmplifyComputePolicyArn`. Pass the live SSR compute role so this update attaches that new policy. The role used for Phase 2 is `candate-voter-amplify-compute`.

```bash
cd infra
sam build
sam deploy --parameter-overrides AmplifyComputeRoleName=candate-voter-amplify-compute
```

The new function `candate-voter-fec-totals` uses the same `FecApiKey`. It stops when less than 60 seconds remain (`getRemainingTimeInMillis`), writes a `partial` status with a candidate cursor, and the next schedule continues after that cursor. A finished pass writes `success` and clears the cursor. Amplify needs no new variable for the job. Redeploy the site so the pages read the new rows. The server uses `us-east-1` when `AWS_REGION` is unset.

### Brand images and site copy

The same `sam deploy` creates private bucket `candate-voter-media-<account id>` and lets the compute role read and write only `brand/*`. Set one Amplify variable, then redeploy the site:

| Name | Value |
| --- | --- |
| `CANDATE_MEDIA_BUCKET` | Stack output `MediaBucketName` |

Do not set `AWS_REGION`. Copy, correction status, and last-checked notes use the existing `candate-voter` table under `CONTENT#` and `CHECK#` keys. The Cognito `admin` group gates `/admin`.

### Make accounts live

Phase 2 is deployed. `samconfig.toml` sets stack `candate-voter-data`, region `us-east-1`, and `CAPABILITY_IAM CAPABILITY_NAMED_IAM`. The compute policy is output `AmplifyComputePolicyArn`. It does not use a fixed name, because replacing a named policy returns `AlreadyExists`.

The role is the Amplify SSR compute role, not the build role. Do not remove its existing `GetItem` and `Query` policy on `candate-voter`.

If the parameter was empty, attach the output `AmplifyComputePolicyArn` to that role. The policy allows read/write on `candate-voter-users`, including `DeleteItem` so a follow can be removed, and `dynamodb:PutItem` / `dynamodb:UpdateItem` on `candate-voter` only when the partition key matches `CORRECTION#*`. Listing reports is `dynamodb:Query` on `gsi1` limited to partition `CORRECTIONS`.

Then set these Amplify branch environment variables and redeploy so `scripts/write-amplify-server-env.mjs` copies them into `.env.production`:

| Name | Value |
| --- | --- |
| `COGNITO_USER_POOL_ID` | Stack output `UserPoolId` |
| `COGNITO_CLIENT_ID` | Stack output `UserPoolClientId` |
| `CANDATE_USERS_TABLE` | Stack output `UsersTableName` (`candate-voter-users`) |

Do not set `AWS_REGION` in Amplify. The console rejects names that start with `AWS_`. DynamoDB and Cognito calls use `us-east-1` when it is unset.

Cognito sends its own verification code with the pool’s default email (a low daily quota). Google sign-in is not in the template. There is no client secret and no `FEC_API_KEY` on Amplify.

`NEXT_PUBLIC_*` values are inlined at build time. Changing `NEXT_PUBLIC_BASE_PATH` requires a new build.

Copy names from `.env.example`. That file has no secrets.

### Custom domain

After the first deploy, in Amplify → **Domain management**, add `voter.naijei.com`. Create the DNS records Amplify shows at the DNS host for `naijei.com`. This repo does not change DNS.

The separate redirect from `naijei.com/voter` to `https://voter.naijei.com` belongs on the apex site. That redirect does not use `basePath`.

## Base path

Default is the domain root, which is correct for `voter.naijei.com`.

If CloudFront later serves this app at `https://naijei.com/voter`, set `NEXT_PUBLIC_BASE_PATH=/voter` and redeploy. `next.config.ts` sets both `basePath` and `assetPrefix` from that variable (leading slash added, trailing slash removed, empty and `/` ignored). App links stay relative (`/races/...` via `next/link`); do not hard-code asset URLs at the apex host.

## Decisions

- **npm** and `package-lock.json`, because Amplify's build runs `npm ci`.
- **Next.js 15.5** App Router, TypeScript, ESLint, Tailwind CSS. Amplify Hosting compute documents SSR support through Next.js 15, so this app does not use Next.js 16.
- **Amplify Hosting (`amplify.yml`, `WEB_COMPUTE`)**, not Amplify Gen 2 and not a static export. Production build is `next build` (webpack). `npm run dev` uses Turbopack locally.
- **System font stack** so the Amplify build does not depend on downloading fonts.
- **DynamoDB single table plus a SAM-scheduled Lambda** beside Amplify Hosting. The hosting build stays `amplify.yml` / `WEB_COMPUTE`. Gen 2 (`ampx`, AppSync) is not required for this ingest path.
- **Read-only `/api/v1` plus public API documentation** for agents. `POST /api/chat` is a buffered, keyless browser route over the same DynamoDB rows. The chat UI is a separate frontend. `CANDATE_API_KEY` gates `/api/v1` only. `FEC_API_KEY` stays off the Next app. Bedrock uses the compute role.
