# Governors data

`data/us-governors.json` holds the 50 sitting state governors for the Ask tool `get_state_executives` and the governor line on state pages. It exists so a question such as "Which party does the governor of Kentucky belong to?" is answered from a record, never from a guess.

## What is in a row

`state`, `stateName`, `name`, `party`, `termStart` (start of the current term, from NGA), `inOfficeSince` (start of the unbroken run of terms ending in the current one), `termEndsYear` (year the current term is scheduled to end), `verifiedBy`, and `sources` (NGA page, plus the governor's official state page when it was checked). A field no source gave is `null`: a gap, not a guess. A row with no name or party is not a record, and the tool and state page skip it.

## How it is built and checked

Restore the offline builder with `git show 7e4d15e:scripts/build-us-governors.py > scripts/build-us-governors.py`. Run `python3 scripts/build-us-governors.py` with network access. It takes about two minutes.

1. **nga**: name, party and every term with dates are read from the governor's page on nga.org (`/governors/<state>/`). The NGA current-governors index lists the same 50 names.
2. **official-site**: the governor's official state page must load and name the governor. A few state sites rate-limit scripts; those pages are listed in `HAND_CHECKED` in the script after being read by hand on the as-of date. A row still shows only the checks it passed.
3. **wikipedia**: name and party must agree with Wikipedia's "List of current United States governors". The year each term ends comes from the same page (NGA does not publish end dates for sitting terms).

Result on the as-of date: all 50 rows pass `nga` and `wikipedia`; 48 also pass `official-site`. New Hampshire and South Dakota's official pages could not be read by a script or by hand that day, so those two rows have two checks.

## Dates and limits

- As of **2026-12-09**. Governors elected on Nov. 3, 2026 take office from December 2026 to January 2027. A new governor appears when NGA lists them as current (Alaska's took office Dec. 7, 2026 and Hawaii's governor's new term began the same day). Until then the sitting governor stays. New York's current term ends in 2026; NGA lists no later term yet.
- Party is as NGA lists it. Minnesota's Democratic governor belongs to the Democratic-Farmer-Labor Party (`partyNote`).
- Only governors. There are no records for lieutenant governors, attorneys general, secretaries of state, mayors or other officials, and the tool says so.
- Only facts are stored. No NGA or Wikipedia text is copied (see `THIRD_PARTY_NOTICES.md`).

## Grounding rule for party claims

`src/lib/chat/party-grounding.ts`. For a factual affiliation question ("What party is …", "Which party does … belong to"), any party named in the answer must come from a tool record of the same turn that is about the person or office asked about. Otherwise the answer is the records themselves (when a matching record exists with another party) or "I don't have that record". A party is never inferred from another office, a state's Congress delegation or the page the visitor is on.
