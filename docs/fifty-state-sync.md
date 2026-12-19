# THE VOTE: 50-state data sync

Every state page and Ask answer comes from one of four public records. No other state data is written by hand.

| Record | Source | Refresh | Where it lands |
| --- | --- | --- | --- |
| Who filed to run (Senate, House, President) | FEC electronic Form 2 feed | Every 6 hours, `candate-voter-fec-ingest` Lambda | DynamoDB `RACE#…`, `CAND#…`, `FILING#…` rows |
| Campaign money totals | OpenFEC candidate totals, committee reports, Schedule E aggregates | Every 6 hours, `candate-voter-fec-totals` Lambda | DynamoDB finance rows |
| Who holds office now | [unitedstates/congress-legislators](https://github.com/unitedstates/congress-legislators) (CC0) | Weekly GitHub workflow | `data/us-congressional-officeholders.json` |
| State election offices | [USAGov state election offices](https://www.usa.gov/state-election-office) | By hand when a link breaks | `data/state-election-offices.json` |

The local office inventory (`data/local-offices-by-state.json`) and the news directory (`data/state-news-sources.json`) are checked-in reference files. They list office types and outlet names only: no people, no county ballots and no article text.

## FEC Lambdas

`infra/template.yaml` schedules both Lambdas with `ScheduleExpression` (default `rate(6 hours)`).

- `CANDATE_STATES` lists all 50 postal codes. Filings and totals for other places (D.C., territories) are skipped. Unset would keep every state.
- `FEC_HOURLY_LIMIT` is `900`. The client spaces calls by 3,600 s / 900 = 4 s and stops at 900 calls in an hour. Each run is capped at 15 minutes, so one run sends at most about 225 calls and two runs that start together stay under the free key's 1,000 per hour.
- `npm run ingest` reads `CANDATE_STATES` and `FEC_HOURLY_LIMIT` the same way, with the same 900 default.

When FEC raises the key (to 7,200 per hour on request), set `FEC_HOURLY_LIMIT` to a number below the new limit.

## Members of Congress

`.github/workflows/sync-congress-legislators.yml` runs Mondays at 11:00 UTC and on demand (`workflow_dispatch`).

1. `npm run sync:congress` (`scripts/sync-congress-legislators.ts`) downloads `legislators-current.json` and `legislators-social-media.json`.
2. `buildCongressDataset` keeps the 50 states, spells out party names ("Democratic", "Republican"), uses district `0` for at-large seats and skips rows missing a name, id, state or term dates.
3. `datasetProblems` blocks the write when the result looks wrong: fewer than 90 senators, a House outside 400–435, or more than two senators in a state.
4. The file is rewritten only when the member list changed. It records `source`, `sourceUrl`, `license` and `retrievedAt`.
5. `test/officials.test.ts` must pass, then the workflow opens a pull request on `automation/sync-congress-legislators` for review.

Run it locally with `npm run sync:congress`, or `npm run sync:congress -- --check` to exit 1 when the file is out of date.

Pages read the file through `delegationFor(state, now)`, which drops terms that have ended (terms change at noon Eastern, 17:00 UTC). Ask reads it through the `list_officeholders` tool.

## Ask

Ask uses the same records through its tools: `list_races`, `get_race`, `search_candidates`, `get_candidate`, `list_filings`, `get_coverage`, `get_freshness`, `list_officeholders`, `get_local_offices` and `get_kentucky_ballot`. No tool reads news text. The model is Amazon Nova Micro by default, with the Bedrock Guardrail set by `BEDROCK_GUARDRAIL_ID` and `BEDROCK_GUARDRAIL_VERSION`.

## Next hooks

These are not built. Each needs its own plan and source review before it ships.

- **State legislatures (OpenStates).** A `scripts/sync-openstates.ts` that writes `data/{st}/legislators.json` from the OpenStates bulk files, read through a `stateLegislatorsFor(state)` helper and a `list_state_legislators` Ask tool. Needs an OpenStates API key in GitHub secrets.
- **Candidate lists from secretaries of state.** A per-state importer for official candidate filing lists, starting with states that publish CSV or JSON. Each state's adapter lives under `src/lib/sos/{st}.ts` and writes the same ballot shape `kyBallot` uses, so a state can move to the full guide.
- **County ballots.** Only from an official county clerk or state feed. Until one is connected, state pages show “Coming next”.
