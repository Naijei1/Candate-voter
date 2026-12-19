# Local government directory

Every county, city, town or township, special district and school system in the 50 states, from Luke Wyatt's Dec 3, 2026 email ("Every local government body by state"). It powers the "Local governments" sections, `/states/[state]/local-governments` and the Ask tool `get_local_governments`.

## Source and license

Workbook: `The_Vote_Local_Government_Directory.xlsx` (sha256 in `data/local-governments/index.json`). Its "Directory guide" tab names the sources:

| Source | License | As of |
| --- | --- | --- |
| [U.S. Census Bureau, 2026 Government Units Listing](https://www.census.gov/data/datasets/2026/econ/gus/public-use-files.html) (Governments Units Survey; published Sept 24, 2026) | Public domain (U.S. Government work) | June 30, 2026 inventory |
| [Census 2026 Gazetteer files](https://www.census.gov/geographies/reference-files/time-series/geo/gazetteer-files.2026.html) | Public domain | 2026 |
| [WhoGoverns](https://whogoverns.org/data) | CC0 1.0 (stated on the site) | Not stated |
| [CivicPatch open-data](https://github.com/CivicPatch/open-data/tree/e46d650/data) | CC0-1.0 (repository license) | Commit e46d650 |

The workbook also carried 1,358 governing-body labels (for example "Borough Assembly") whose basis was the NACo County Governance Project. NACo publishes no license, so we do not republish them: `scripts/build-local-governments.py` leaves those labels and their basis blank. A blank governing body means no openly licensed source gave one. The labels that remain come from Census (the unit's own name or contact field), WhoGoverns and CivicPatch office titles, or a cited constitution, code section or county website, and the "Basis for body label" column says which.

## What is in it

| Piece | Rows |
| --- | --- |
| Governments and school systems (50 state tabs) | 93,048 |
| Counties and county equivalents | 3,143 (county areas tab) |
| County board office rows (29 states, 1,651 counties) | 8,592 |
| Council office rows (18 states, 4,767 cities, towns and townships) | 8,796 |

By Census category: county 3,031; municipal 19,488; town or township 16,173; special district 40,510; independent school system 12,525; dependent school system 1,321. The site groups both school kinds as "School districts". 419 records are marked Dormant by the Census.

Not imported: the "Places and towns" tab (41,946 geographic names and IDs, not governments). The workbook's county-board column on each state tab is dropped because the County board offices tab carries the same information in full.

## Data quality (checked when importing)

- 93,048 rows, 93,048 unique Census unit IDs, none blank. Every county area on a state tab exists on the County areas tab.
- Every council unit ID exists on its state tab, in the same state.
- Blank means the source did not report it, and stays blank: governing body (82,244 blank), website (52,265 blank), county area (48 blank: Census reported no county for them, mostly in Alaska), parent of dependent school system (blank except the 1,321 dependent systems).
- Names are Census's own, mostly in capitals with Census abbreviations (`INDEP SCH DIST`). The site fixes capital letters at display time only.
- Websites come from governments' own Census reports, mostly without a scheme. The conversion drops `http://` and lowercases the host; the site restores `http://` when it links. Links may have changed.
- Board seat labels are sometimes inventory labels; `state-profile-default` as a source is a WhoGoverns state-level default.

## Rebuild

```
git show 7e4d15e:scripts/build-local-governments.py > scripts/build-local-governments.py
pip install openpyxl
python3 scripts/build-local-governments.py /path/to/The_Vote_Local_Government_Directory.xlsx
```

Writes `data/local-governments/<code>.json` (50 files, about 7 MB, largest 0.5 MB) and `index.json` (source notes, totals, per-state counts). Output is deterministic and the script stops on a duplicate ID, an unknown category, a missing county or a council unit without a record. `test/local-geo-lookup.test.ts` checks the totals.

File shape (`<code>.json`): string tables (`counties`, `types`, `bodies`, `bases`, `parents`) and `rows`, each `[name, countyIndex, categoryIndex, typeIndex, bodyIndex, basisIndex, website, censusUnitId, parentIndex, dormant, councilIndex]` with `-1` for blank. `councils` holds office titles and source-link indexes per unit; `boards` holds county board offices.

## How it ships

Files are loaded on the server only, one state at a time, through `src/lib/local/governments.ts` (a dynamic import, so each state is its own lazy server chunk). Nothing in the browser bundle reads the data; a test fails if a client component imports it. State pages render a counts section and a plain GET search form, so filters work without JavaScript; `/states/[state]/local-governments` renders 25 records per page on the server. Filtered and paginated URLs are `noindex` with the unfiltered page as canonical.

To refresh: get the next Census Government Units Listing, rebuild the workbook, rerun the script and open a PR.
