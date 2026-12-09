#!/usr/bin/env python3
"""Build data/incoming-congress-120.json from Luke Wyatt's research workbook.

    python3 scripts/import-incoming-congress.py US_Presidents_VPs_and_Congress.xlsx

One-time import (workbook prepared 2026-12-03). It reads the "120th Senate" and "120th House"
tabs, drops the six non-voting delegates (the site covers the 50 states), checks every
continuing senator against data/us-congressional-officeholders.json, and writes one row per
seat. Nothing is guessed: seats the workbook marks TBD stay "pending".

After the first import, edit the JSON by hand (or re-run with newer workbook) as states certify.
Kentucky rows are overridden at read time by data/ky-certified-results.json.
"""
import json
import re
import sys
from pathlib import Path

import openpyxl

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "incoming-congress-120.json"
PARTY = {"Democrat": "Democratic", "Republican": "Republican", "Independent": "Independent"}
STATES_50 = set("AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY".split())

SHEET = {
    "id": "luke-sheet",
    "name": "Luke Wyatt, “U.S. Presidents, VPs and Members of Congress” workbook (120th Senate and 120th House tabs), prepared Dec. 3, 2026",
    "basis": "AP race calls (Fox News AP race-call feed) and news reports as of Dec. 3, 2026; Senate results via Wikipedia, with Alaska and Mississippi confirmed by AP. Unofficial until states certify.",
    "url": None,
}
MN_CANVASS = {
    "id": "mn-canvass",
    "name": "Minnesota State Canvassing Board certification of Minnesota’s 1st District, Dec. 8, 2026 (MPR News, KTTC)",
    "basis": "Reported by MPR News and KTTC after the board met on Dec. 8, 2026. Luke’s workbook, prepared Dec. 3, still lists this seat as TBD.",
    "url": "https://www.mprnews.org/story/2026/12/08/jake-johnsons-upset-close-legislative-races-go-before-minnesota-canvassing-board",
}
LEGISLATORS = {
    "id": "congress-legislators",
    "name": "unitedstates/congress-legislators member list (terms that run past Jan. 3, 2027)",
    "basis": "Senators in Classes 1 and 3 were not on the 2026 ballot; their current terms continue into the 120th Congress.",
    "url": "https://github.com/unitedstates/congress-legislators",
}
KY_SBE = {
    "id": "ky-sbe",
    "name": "Kentucky State Board of Elections, certified general election results (certified Nov. 23, 2026)",
    "basis": "Read from data/ky-certified-results.json at build time; replaces the workbook’s Kentucky rows.",
    "url": "https://elect.ky.gov/results/2020-2029/Documents/2026%20General%20Certification%20of%20Vote%20Totals%20Final.pdf",
}


def kind_of(status: str) -> str:
    s = status.lower()
    if s.startswith("continuing"):
        return "continuing"
    if s.startswith("re-elected"):
        return "reelected"
    if s.startswith("won special") or s.startswith("new"):
        return "new"
    return "pending"


def note_of(status: str):
    moved = re.search(r"moved from district (\d+)", status)
    if moved:
        return f"Moved from district {moved.group(1)}."
    if "former house member returning" in status.lower():
        return "Former House member returning."
    if "returning former senator" in status.lower():
        return "Former senator returning."
    return None


def main() -> None:
    wb = openpyxl.load_workbook(sys.argv[1], read_only=True, data_only=True)
    current = {m["bioguide"]: m for m in json.loads((ROOT / "data" / "us-congressional-officeholders.json").read_text())["members"]}
    seats = []
    problems = []
    skipped = []
    for r in wb["120th Senate"].iter_rows(min_row=4, values_only=True):
        if not r[0]:
            continue
        state, _, cls, name, party, status, term_end, bioguide = r[:8]
        kind = kind_of(status)
        row = {"state": state, "office": "senate", "senateClass": int(cls), "district": None, "name": name, "party": PARTY[party], "bioguide": bioguide, "kind": kind, "status": "unofficial", "termEndsYear": int(term_end), "note": note_of(status), "source": "luke-sheet"}
        member_now = current.get(bioguide) if bioguide else None
        if kind == "new" and member_now and member_now["office"] == "senate" and member_now["state"] == state:
            row.update(kind="reelected", note="Serves now; won the election for this seat.")
        if status.startswith("Seat expected to be vacated"):
            row.update(name=None, party=None, bioguide=None, kind="pending", status="pending", note=f"Held now by {name}, who was elected {'Minnesota' if state == 'MN' else 'Tennessee'} governor. The seat is expected to be vacated and the successor is not named yet.", source="luke-sheet")
        elif kind == "continuing":
            member = current.get(bioguide)
            if not member or member["state"] != state or member["office"] != "senate" or int(member["termEnd"][:4]) != int(term_end):
                problems.append(("continuing senator does not match congress-legislators", r))
            row["status"] = "continuing"
            row["source"] = "congress-legislators"
        seats.append(row)
    for r in wb["120th House"].iter_rows(min_row=4, values_only=True):
        if not r[0]:
            continue
        state, _, district, name, party, status, bioguide = r[:7]
        if state not in STATES_50:
            skipped.append((state, name))
            continue
        district = 0 if district == "At-large" else int(district)
        kind = kind_of(status)
        row = {"state": state, "office": "house", "senateClass": None, "district": district, "name": name, "party": PARTY.get(party), "bioguide": bioguide, "kind": kind, "status": "unofficial", "termEndsYear": 2029, "note": note_of(status), "source": "luke-sheet"}
        if name == "TBD":
            match = re.search(r"- (.+?) \((D|R)\) vs\. (.+?) \((D|R)\)", status)
            if state == "MN":
                row.update(name="Jake Johnson", party="Democratic", kind="new", status="certified", certifiedOn="2026-12-08", note="Minnesota State Canvassing Board certified the result after a recount. Luke’s workbook, prepared Dec. 3, still listed it as TBD.", source="mn-canvass")
            else:
                names = {"D": "Democratic", "R": "Republican"}
                row.update(name=None, party=None, bioguide=None, kind="pending", status="pending", note=f"Runoff on Dec. 12, 2026: {match.group(1)} ({names[match.group(2)]}) vs. {match.group(3)} ({names[match.group(4)]}).")
        seats.append(row)
    for row in seats:
        row["termEndsYear"] = row["termEndsYear"] if row["kind"] != "pending" else None
    if problems:
        raise SystemExit("\n".join(map(str, problems)))
    data = {
        "congress": 120,
        "convenes": "2027-01-03",
        "asOf": "2026-12-08",
        "sources": [SHEET, LEGISLATORS, KY_SBE, MN_CANVASS],
        "delegatesLeftOut": [f"{s} {n}" for s, n in skipped],
        "seats": seats,
    }
    OUT.write_text(json.dumps(data, indent=1, ensure_ascii=False) + "\n")
    print(f"wrote {OUT.relative_to(ROOT)}: {len(seats)} seats; left out {len(skipped)} delegates")


main()
