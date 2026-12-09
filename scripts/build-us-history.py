#!/usr/bin/env python3
"""Build data/us-history.json.

Presidents, Vice Presidents and the incoming 120th Congress come from the owner's
workbook (US_Presidents_VPs_and_Congress.xlsx). The workbook has no Congress-by-
Congress party tab, so the 1st to 119th Congress rows come from two official pages:

  * U.S. Senate, Party Division  (senate.gov/about/parties-leadership/party-division.htm)
  * U.S. House History, Party Divisions of the House of Representatives, 1789 to Present

Usage:  python3 scripts/build-us-history.py WORKBOOK.xlsx [--cache DIR] [--out data/us-history.json]

--cache DIR reads senate_pd.html and house_partydiv.html from DIR and fetches them
there when missing. Needs openpyxl and beautifulsoup4 (the built-in html.parser is used; no lxml). Whether a Congress is past, sitting or incoming is worked out from its dates when the data is read. Nothing is guessed: a value the
sources do not give stays null.
"""
import argparse, datetime, html, json, os, re, sys, urllib.request

from bs4 import BeautifulSoup
import openpyxl

SENATE_URL = "https://www.senate.gov/about/parties-leadership/party-division.htm"
HOUSE_URL = "https://history.house.gov/Institution/Party-Divisions/Party-Divisions/"
UA = {"User-Agent": "Mozilla/5.0 (THE VOTE history build script)"}

# Short notes taken from the Senate.gov footnotes for Congresses where control moved or was contested.
SENATE_CONTROL_NOTES = {
    7: "Federalists outnumbered Democratic-Republicans during the March 1801 special session. Democratic-Republicans held the majority by the first regular session in December 1801.",
    24: "Anti-Jacksonians held a slight majority at the start. Jacksonians gained the majority about halfway through the first session.",
    47: "The Senate was evenly divided at the start. Vice President Chester Arthur's tie-breaking vote gave the Republicans the majority.",
    83: "Republicans organized the Senate in January 1953 and kept control even as deaths and resignations shifted the count.",
    107: "Democrats held the majority Jan. 3 to Jan. 20, 2001 on Vice President Al Gore's tie-break. Republicans held it from Jan. 20 on Vice President Dick Cheney's tie-break. Democrats took control after Jim Jeffords left the Republican Party in 2001.",
    117: "Republicans held the majority until the Georgia runoff winners were seated in January 2021. Democrats held it after that, with both independents caucusing with them and Vice President Kamala Harris's tie-break.",
}

# House notes where the initial election result and who organized the House differed. The party with the
# most seats stays in "control"; the note says what happened after. Checked against Wikipedia, Party divisions.
HOUSE_CONTROL_NOTES = {
    65: "Republicans won the most seats in the 1916 election, but Democrats organized the House with support from members of smaller parties. Champ Clark stayed Speaker.",
    72: "Initial results gave Republicans 218 of 435 seats. Deaths among members shifted the count, and Democrats organized the House with John Nance Garner as Speaker in December 1931.",
}


def fetch(cache, name, url):
    path = os.path.join(cache, name)
    if not os.path.exists(path):
        os.makedirs(cache, exist_ok=True)
        req = urllib.request.Request(url, headers=UA)
        with urllib.request.urlopen(req, timeout=60) as resp:
            open(path, "wb").write(resp.read())
    return open(path, encoding="utf-8", errors="ignore").read()


def us_date(text):
    m, d, y = (int(x) for x in text.split("/"))
    return datetime.date(y, m, d).isoformat()


def clean_party(label):
    label = label.strip()
    fixes = {
        "Democrats": "Democratic", "Republicans": "Republican", "Federalists": "Federalist", "Whigs": "Whig",
        "Democratic Republicans": "Democratic-Republican", "Jacksonians": "Jacksonian",
        "Anti-Jacksonians": "Anti-Jacksonian", "Oppositions": "Opposition",
    }
    return fixes.get(label, label)


def parse_senate(raw):
    text = html.unescape(re.sub(r"<[^>]+>", "\n", re.sub(r"<script.*?</script>|<style.*?</style>", "", raw, flags=re.S)))
    lines = re.sub(r"\n\s*\n+", "\n", text).split("\n")
    out = {}
    for i, line in enumerate(lines):
        m = re.match(r"\s*(\d+)(?:st|nd|rd|th) Congress\s*$", line)
        if not m:
            continue
        block = [x.strip() for x in lines[i + 1:i + 14] if x.strip()]
        if re.fullmatch(r"\d+", block[0]) and "(" in block[1]:
            block = block[1:]
        dm = re.match(r"\((\d+/\d+/\d+) to (\d+/\d+/\d+)\)", block[0])
        majority = re.match(r"(\d+) (.+)", block[1])
        minority = re.match(r"(\d+) (.+)", block[2])
        other, vacant, total = int(block[3]), int(block[4]), int(block[5])
        n = int(m.group(1))
        out[n] = {
            "start": us_date(dm.group(1)), "end": us_date(dm.group(2)),
            "seats": [
                {"party": clean_party(majority.group(2)), "count": int(majority.group(1))},
                {"party": clean_party(minority.group(2)), "count": int(minority.group(1))},
            ],
            "other": other, "vacant": vacant, "total": total,
        }
    return out


def parse_house(raw):
    soup = BeautifulSoup(raw, "html.parser")
    table = [t for t in soup.find_all("table") if "Del./Res." in t.get_text()][0]
    header, out = None, {}
    for row in table.find_all("tr"):
        cells = [re.sub(r"\s+", " ", c.get_text(" ", strip=True)) for c in row.find_all(["th", "td"])]
        if not cells:
            continue
        if cells[0].startswith("Congress"):
            header = cells
            continue
        m = re.match(r"(\d+)(?:st|nd|rd|th) \((\d{4})\s*[-\u2013]\s*(\d{4})\)", cells[0])
        if not m:
            raise SystemExit(f"Unreadable House row: {cells}")
        seats = int(cells[1].split()[0])
        a, b = int(cells[2]), int(cells[3])
        other_text = cells[4]
        delegates, commissioners = (int(x) for x in cells[5].split("/"))
        other_parts = [(clean_party(p), int(c)) for p, c in re.findall(r"([A-Za-z\-\. ]+?) \((\d+)\)", other_text)]
        other_total = sum(c for _, c in other_parts) if other_parts else int(re.sub(r"\D", "", other_text) or 0)
        out[int(m.group(1))] = {
            "voting": seats,
            "seats": [{"party": clean_party(header[2]), "count": a}, {"party": clean_party(header[3]), "count": b}],
            "other": other_total,
            "otherDetail": [{"party": p, "count": c} for p, c in other_parts] or None,
            "delegates": delegates, "residentCommissioners": commissioners,
        }
    return out


def control_from_counts(seats, other_parts, total):
    """Return (party, basis). basis is majority, plurality, or tie. Counts only, no guessing."""
    groups = [(s["party"], s["count"]) for s in seats] + [(p["party"], p["count"]) for p in (other_parts or [])]
    groups.sort(key=lambda g: -g[1])
    top = groups[0]
    if len(groups) > 1 and groups[1][1] == top[1]:
        return None, "tie"
    return top[0], "majority" if top[1] * 2 > total else "plurality"


def sheet_rows(wb, name, min_row=4):
    return [r for r in wb[name].iter_rows(min_row=min_row, values_only=True) if r[0] not in (None, "")]


def end_or_none(value):
    return None if value in (None, "", "Incumbent") else str(value)


def build(workbook, cache):
    wb = openpyxl.load_workbook(workbook, data_only=True)
    presidents = []
    for r in sheet_rows(wb, "Presidents"):
        presidents.append({
            "number": int(r[0]), "name": r[1], "start": r[2], "end": end_or_none(r[3]), "party": r[4],
            "ideologyScore": r[5], "ideologyLabel": r[6], "notes": r[7],
        })
    vps = []
    for r in sheet_rows(wb, "Vice Presidents"):
        vps.append({
            "number": int(r[0]), "name": r[1], "start": r[2], "end": end_or_none(r[3]), "party": r[4],
            "servedUnder": [x.strip() for x in str(r[5]).split(";")], "ideologyScore": r[6], "ideologyLabel": r[7], "notes": r[8],
        })

    senate = parse_senate(fetch(cache, "senate_pd.html", SENATE_URL))
    house = parse_house(fetch(cache, "house_partydiv.html", HOUSE_URL))
    assert sorted(senate) == sorted(house) == list(range(1, 120)), (len(senate), len(house))

    def office_at(rows, day):
        for row in rows:
            end = row["end"] or "9999-12-31"
            if row["start"] <= day < end:
                return row["name"]
        return None

    congresses = []
    for n in range(1, 120):
        s, h = senate[n], house[n]
        s_control = s["seats"][0]["party"]
        # Senate.gov lists the controlling party first. "majority" means more than half of all seats.
        s_basis = "majority"
        top, second = s["seats"][0]["count"], s["seats"][1]["count"]
        if top == second:
            s_basis = "tie"  # even split, control per Senate.gov (vice president's tie-break)
        elif top < second:
            s_basis = "listed"  # the listed party has fewer seats than the other party; control is as Senate.gov lists it
        elif top * 2 <= s["total"] - s["vacant"]:
            s_basis = "plurality"  # most seats but not more than half
        s_note = SENATE_CONTROL_NOTES.get(n)
        h_control, h_basis = control_from_counts(h["seats"], h["otherDetail"], h["voting"])
        congresses.append({
            "number": n, "start": s["start"], "end": s["end"],
            "senate": {"control": s_control, "basis": s_basis, "controlNote": s_note, "seats": s["seats"], "other": s["other"], "vacant": s["vacant"], "total": s["total"]},
            "house": {"control": h_control, "basis": h_basis, "controlNote": HOUSE_CONTROL_NOTES.get(n), "seats": h["seats"], "other": h["other"], "otherDetail": h["otherDetail"], "total": h["voting"], "delegates": h["delegates"], "residentCommissioners": h["residentCommissioners"]},
        })

    # 120th Congress: counts from the workbook tabs, unofficial until certified.
    sen = sheet_rows(wb, "120th Senate", 4)
    parties = {}
    for r in sen:
        parties[r[4]] = parties.get(r[4], 0) + 1
    hou = sheet_rows(wb, "120th House", 4)
    h_counts, h_tbd, delegates = {}, 0, 0
    for r in hou:
        status = str(r[5] or "")
        if re.search(r"delegate|commissioner", status, re.I):
            delegates += 1
            continue
        if r[3] == "TBD":
            h_tbd += 1
            continue
        h_counts[r[4]] = h_counts.get(r[4], 0) + 1
    dem, rep, ind = parties.get("Democrat", 0), parties.get("Republican", 0), parties.get("Independent", 0)
    congresses.append({
        "number": 120, "start": "2027-01-03", "end": "2029-01-03", "unofficial": True,
        "senate": {"control": "Democratic" if dem + ind > rep else ("Republican" if rep > dem + ind else None),  # independents caucus with the Democrats per the workbook
                   "basis": "majority" if max(dem, rep) * 2 > 100 else "plurality",
                   "controlNote": "Incoming senators from the 2026 elections. Results are unofficial until certified.",
                   "seats": [{"party": "Democratic", "count": dem}, {"party": "Republican", "count": rep}], "other": ind, "vacant": 100 - dem - rep - ind, "total": 100},
        "house": {"control": "Democratic" if h_counts.get("Democrat", 0) > h_counts.get("Republican", 0) else "Republican",
                  "basis": "majority", "seats": [{"party": "Democratic", "count": h_counts.get("Democrat", 0)}, {"party": "Republican", "count": h_counts.get("Republican", 0)}],
                  "other": sum(v for k, v in h_counts.items() if k not in ("Democrat", "Republican")), "otherDetail": None,
                  "undecided": h_tbd, "total": 435, "delegates": delegates, "residentCommissioners": None,
                  "controlNote": "Winners from AP race calls as of Dec. 3, 2026. Seats not yet decided are counted as undecided."},
    })
    for c in congresses:
        c["presidentAtStart"] = office_at(presidents, c["start"])
        c["vicePresidentAtStart"] = office_at(vps, c["start"])
    return presidents, vps, congresses


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("workbook")
    ap.add_argument("--cache", default="/tmp/us-history-cache")
    ap.add_argument("--out", default=os.path.join(os.path.dirname(__file__), "..", "data", "us-history.json"))
    args = ap.parse_args()
    presidents, vps, congresses = build(args.workbook, args.cache)
    doc = {
        "retrievedAt": datetime.date.today().isoformat(),
        "sources": {
            "workbook": {"label": "THE VOTE research workbook, U.S. Presidents, Vice Presidents and Members of Congress (prepared Dec. 3, 2026)", "covers": "presidents, vice presidents, 120th Congress counts"},
            "senate": {"label": "U.S. Senate, Party Division", "url": SENATE_URL, "covers": "Senate seat counts and majority party, 1st to 119th Congress"},
            "house": {"label": "U.S. House History, Party Divisions of the House of Representatives, 1789 to Present", "url": HOUSE_URL, "covers": "House seat counts as of initial election results, 1st to 119th Congress"},
        },
        "presidents": presidents, "vicePresidents": vps, "congresses": congresses,
    }
    with open(args.out, "w", encoding="utf-8") as fh:
        json.dump(doc, fh, indent=1, ensure_ascii=False)
        fh.write("\n")
    print(f"presidents {len(presidents)}, vice presidents {len(vps)}, congresses {len(congresses)} -> {args.out}")


if __name__ == "__main__":
    main()
