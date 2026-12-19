# Incoming Congress, social accounts and committees

Added for Luke Wyatt's Dec. 3, 2026 research email.

## What is on the site

- **Official social media** (X, Facebook, YouTube, Instagram) for current members, on `/officeholders` and on each state page. They come from `legislators-social-media.json` in [unitedstates/congress-legislators](https://github.com/unitedstates/congress-legislators) (CC0). Only accounts that file lists are linked.
- **Committees and subcommittees** with roles (Chair, Vice Chair, Co-chair, Ranking Member, Ex Officio) from `committees-current.json` and `committee-membership-current.json`, stored in `data/congressional-committees.json`. These are the **119th Congress** assignments; the 120th sets its own after Jan. 3, 2027.
- **Incoming Congress (takes office Jan 3, 2027)** on `/officeholders` (Kentucky, plus a state picker) and every state page (`#incoming`), from `data/incoming-congress-120.json`.

## Where each seat's result comes from

| Status label | Meaning | Source |
| --- | --- | --- |
| Certified | The state has certified the result. | Kentucky: `data/ky-certified-results.json` (State Board of Elections, certified Nov. 23, 2026). Minnesota's 1st District: State Canvassing Board, Dec. 8, 2026 (MPR News, KTTC). |
| Members-elect (unofficial until certified) | Winner per AP race calls; not yet certified here. | Luke Wyatt's workbook `US_Presidents_VPs_and_Congress.xlsx`, tabs "120th Senate" and "120th House" (prepared Dec. 3, 2026). |
| Senators whose terms continue | Class 1 and 3 senators not up in 2026. | congress-legislators member list (checked by the test suite against the workbook). |
| Result pending | No named winner. | Louisiana's 5th and 6th Districts (Dec. 12 runoffs), and the Minnesota and Tennessee seats whose senators were elected governor. |

The six non-voting delegates (D.C., Puerto Rico, Guam, U.S. Virgin Islands, American Samoa, Northern Mariana Islands) are left out: the site covers the 50 states.

## Spot checks (Dec. 8, 2026)

Seats checked against public reporting: Alaska Senate (Peltola), Ohio Senate special (Brown), Alabama Senate (Moore), Mississippi Senate (Colom), Maine Senate (Jackson), Kansas Senate (Hamilton), Utah 1st (McAdams), Louisiana 5th (runoff, matches), and the Klobuchar and Blackburn vacancies (match). One difference: the workbook lists Minnesota's 1st District as TBD, and the Minnesota State Canvassing Board certified Jake Johnson on Dec. 8, so that row is updated and cited. An automated check also confirms all 63 continuing senators and every re-elected House member with a Bioguide ID against congress-legislators.

## Updating before Jan. 3

- When a state certifies, change that seat's `status` to `certified`, add `certifiedOn` and a `source` entry with the state's certification link. Kentucky is read from `data/ky-certified-results.json` automatically.
- When the Louisiana runoffs are decided (Dec. 12), fill in the two pending House rows with the certified winner.
- Restore the offline importer with `git show 7e4d15e:scripts/import-incoming-congress.py > scripts/import-incoming-congress.py`. Running `python3 scripts/import-incoming-congress.py <workbook.xlsx>` rebuilds the file from a newer workbook (it reads `data/us-congressional-officeholders.json` to check continuing senators).

## The handover after Jan. 3, 2027

1. The weekly sync (`.github/workflows/sync-congress-legislators.yml`, Mondays 11:00 UTC) runs `npm run sync:congress`, which refreshes `data/us-congressional-officeholders.json` and `data/congressional-committees.json` from congress-legislators, which updates after the swearing-in. **Follow-up:** the workflow's `add-paths` still lists only the members file; add `data/congressional-committees.json` to it (a workflow edit needs a token with the `workflow` scope, so it is not in this PR). Until then, run `npm run sync:congress` locally to refresh committees.
2. After Jan. 3, `incomingPhase` in `src/lib/congress/incoming.ts` checks the synced member list. Until at least 90% of decided seats have a member whose term runs past Jan. 3, 2027, the section stays and says "took office Jan 3, 2027; our member list updates every Monday."
3. Once the synced list has the new terms, the Incoming sections hide themselves. `npm run sync:congress` prints a message saying so. Then retire the feature in one change (deleting only the data file breaks the build):
   - delete `data/incoming-congress-120.json`, `src/lib/congress/incoming.ts` and this file;
   - remove `IncomingList` from `src/app/states/[state]/page.tsx` and `src/app/officeholders/page.tsx`, `IncomingElsewhere` from the officeholders page, and the incoming components from `src/components/tv/Congress.tsx`;
   - remove the `incomingHandoverMessage` import and call from `scripts/sync-congress-legislators.ts`;
   - remove the `get_incoming_congress` tool and its prompt line (`src/lib/chat/tools.ts`, `src/lib/chat/prompt.ts`), the `"incoming"` section from `StatePick.tsx` and `src/app/states/go/route.ts`;
   - delete the incoming tests in `test/officials.test.ts` (keep the social and committee tests).
4. Committees: congress-legislators publishes the 120th assignments after the committees organize. The sync picks them up with no code change, and relabels the file “120th Congress” only once at least half of the members' assignments differ from the checked-in 119th ones, so a sync right after Jan. 3 does not relabel old roles.

## Rebuilding the historical tables

The historical tables use the same workbook. Restore the offline builder with `git show 7e4d15e:scripts/build-us-history.py > scripts/build-us-history.py`. With openpyxl and beautifulsoup4 installed, run `python3 scripts/build-us-history.py WORKBOOK.xlsx` from the repository root.
