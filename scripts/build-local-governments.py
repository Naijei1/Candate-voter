#!/usr/bin/env python3
"""Convert Luke Wyatt's The_Vote_Local_Government_Directory.xlsx into per-state JSON.

Usage:  python3 scripts/build-local-governments.py [path/to/The_Vote_Local_Government_Directory.xlsx]
Needs:  pip install openpyxl  (build time only; the site never reads the workbook)

Writes data/local-governments/<code>.json for each of the 50 states, plus
data/local-governments/index.json (source notes, row counts and per-state totals).
Nothing is invented: blank cells stay blank, names are kept as the Census wrote them,
and the only edits are whitespace trimming and dropping the redundant "http://" prefix
from website addresses (restored when the data is read). Output is deterministic.
See docs/local-governments.md.
"""
import hashlib
import json
import re
import sys
from collections import Counter, OrderedDict, defaultdict
from pathlib import Path

import openpyxl

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "local-governments"
SRC = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("/workspace/luke-research/The_Vote_Local_Government_Directory.xlsx")

STATES = {
    "Alabama": "AL", "Alaska": "AK", "Arizona": "AZ", "Arkansas": "AR", "California": "CA", "Colorado": "CO",
    "Connecticut": "CT", "Delaware": "DE", "Florida": "FL", "Georgia": "GA", "Hawaii": "HI", "Idaho": "ID",
    "Illinois": "IL", "Indiana": "IN", "Iowa": "IA", "Kansas": "KS", "Kentucky": "KY", "Louisiana": "LA",
    "Maine": "ME", "Maryland": "MD", "Massachusetts": "MA", "Michigan": "MI", "Minnesota": "MN",
    "Mississippi": "MS", "Missouri": "MO", "Montana": "MT", "Nebraska": "NE", "Nevada": "NV",
    "New Hampshire": "NH", "New Jersey": "NJ", "New Mexico": "NM", "New York": "NY", "North Carolina": "NC",
    "North Dakota": "ND", "Ohio": "OH", "Oklahoma": "OK", "Oregon": "OR", "Pennsylvania": "PA",
    "Rhode Island": "RI", "South Carolina": "SC", "South Dakota": "SD", "Tennessee": "TN", "Texas": "TX",
    "Utah": "UT", "Vermont": "VT", "Virginia": "VA", "Washington": "WA", "West Virginia": "WV",
    "Wisconsin": "WI", "Wyoming": "WY",
}
# Census government category -> short id used by the site, in display order.
CATEGORIES = [
    ("County government", "county"),
    ("Municipal government", "municipal"),
    ("Town or township government", "township"),
    ("Special district", "special"),
    ("Independent school system", "school"),
    ("Dependent school system", "dependent-school"),
]
CAT_INDEX = {name: i for i, (name, _) in enumerate(CATEGORIES)}
NACO_BASIS = "NACo county profile"
HEADER = ["County area", "Government category", "Local type or function", "Census government name",
          "Governing body title or type", "Basis for body label", "Reported county board offices",
          "Census-listed website", "Census unit ID", "County GEOID", "Parent of dependent school system", "Activity"]


def clean(value):
    if value is None:
        return ""
    text = re.sub(r"\s+", " ", str(value)).strip()
    return text


def table_rows(ws, first_header):
    rows = [[clean(c) for c in r[1:]] for r in ws.iter_rows(values_only=True)]
    start = next(i for i, r in enumerate(rows) if r and r[0] == first_header)
    return rows[start], [r for r in rows[start + 1:] if any(r)]


class Table:
    """String table: values are stored once and referenced by index."""

    def __init__(self):
        self.items, self.index = [], {}

    def add(self, value):
        if not value:
            return -1
        if value not in self.index:
            self.index[value] = len(self.items)
            self.items.append(value)
        return self.index[value]


def website(value):
    value = clean(value)
    if not value:
        return ""
    if re.match(r"(?i)^https?://", value):
        scheme, rest = value.split("://", 1)
    else:
        scheme, rest = "http", value
    host, sep, path = rest.partition("/")
    rest = host.lower() + sep + path
    return ("https://" + rest) if scheme.lower() == "https" else rest


def main():
    if not SRC.exists():
        sys.exit(f"Workbook not found: {SRC}")
    sha = hashlib.sha256(SRC.read_bytes()).hexdigest()
    wb = openpyxl.load_workbook(SRC, read_only=True)
    guide = {r[1]: r[2] for r in ([clean(c) for c in row] for row in wb["Directory guide"].iter_rows(values_only=True)) if len(r) > 2 and r[1] and r[2]}

    _, county_rows = table_rows(wb["County areas"], "State")
    counties_by_state = defaultdict(list)
    for state, county, geoid, unit, offices in (r[:5] for r in county_rows):
        counties_by_state[state].append((county, geoid))

    _, board_rows = table_rows(wb["County board offices"], "State")
    boards = defaultdict(lambda: defaultdict(OrderedDict))
    board_sources = defaultdict(lambda: defaultdict(list))
    for state, county, title, seat, method, source, _id in (r[:7] for r in board_rows):
        entry = boards[state][county].setdefault((title, method), [0])
        entry[0] += 1
        if source and source not in board_sources[state][county]:
            board_sources[state][county].append(source)

    _, council_rows = table_rows(wb["Local council offices"], "State")
    councils = defaultdict(lambda: defaultdict(lambda: {"titles": [], "urls": []}))
    for state, _county, _name, title, url, unit in (r[:6] for r in council_rows):
        entry = councils[state][unit]
        entry["titles"].append(title)
        if url and url not in entry["urls"]:
            entry["urls"].append(url)

    OUT.mkdir(parents=True, exist_ok=True)
    dropped_naco = 0
    index_states = OrderedDict()
    totals = Counter()
    seen_ids = set()
    for name, code in STATES.items():
        header, rows = table_rows(wb[name], "County area")
        if header[:12] != HEADER:
            sys.exit(f"Unexpected columns on {name}: {header}")
        counties = [c for c, _ in counties_by_state[name]]
        county_idx = {c: i for i, c in enumerate(counties)}
        geoids = [g for _, g in counties_by_state[name]]
        types, bodies, bases, parents = Table(), Table(), Table(), Table()
        out_rows, per_cat, per_county, units = [], Counter(), Counter(), set()
        council_map = councils.get(name, {})
        council_list, council_urls, council_of = [], Table(), {}
        for county, cat, typ, gname, body, basis, _boardcol, site, unit, geoid, parent, activity in (r[:12] for r in rows):
            if cat not in CAT_INDEX:
                sys.exit(f"Unknown category {cat!r} in {name}")
            if unit in seen_ids:
                sys.exit(f"Duplicate Census unit ID {unit}")
            seen_ids.add(unit)
            units.add(unit)
            if county and county not in county_idx:
                sys.exit(f"{name}: county {county!r} missing from County areas")
            if activity not in ("Active", "Dormant"):
                sys.exit(f"Unknown activity {activity!r}")
            if basis.startswith(NACO_BASIS):
                # NACo's county labels have no license, so they are not republished.
                # The label stays blank; Census, WhoGoverns and CivicPatch labels remain.
                body, basis = "", ""
                dropped_naco += 1
            council = -1
            if unit in council_map:
                entry = council_map[unit]
                council = len(council_list)
                council_list.append([entry["titles"], [council_urls.add(u) for u in entry["urls"]]])
            per_cat[cat] += 1
            if county:
                per_county[county] += 1
            out_rows.append([gname, county_idx.get(county, -1), CAT_INDEX[cat], types.add(typ), bodies.add(body),
                             bases.add(basis), website(site), unit, parents.add(parent), 1 if activity == "Dormant" else 0, council])
        unmatched = [u for u in council_map if u not in units]
        if unmatched:
            sys.exit(f"{name}: council units not in directory: {unmatched[:3]}")
        board_out, src_table = [], Table()
        for county, offices in boards.get(name, {}).items():
            board_out.append([county_idx[county], [[t, seats[0], m] for (t, m), seats in offices.items()],
                              [src_table.add(s) for s in board_sources[name][county]]])
        board_out.sort(key=lambda b: b[0])
        counts = [per_cat.get(c, 0) for c, _ in CATEGORIES]
        payload = OrderedDict([
            ("code", code), ("name", name), ("categories", [cid for _, cid in CATEGORIES]),
            ("counties", counties), ("geoids", geoids), ("types", types.items), ("bodies", bodies.items),
            ("bases", bases.items), ("parents", parents.items),
            ("rows", out_rows),
            ("councils", council_list), ("councilUrls", council_urls.items),
            ("boards", board_out), ("boardSources", src_table.items),
        ])
        (OUT / f"{code.lower()}.json").write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
        index_states[code] = OrderedDict([
            ("name", name), ("total", len(out_rows)), ("counts", dict(zip([cid for _, cid in CATEGORIES], counts))),
            ("counties", len(counties)), ("countiesWithBoardOffices", len(board_out)),
            ("boardOffices", sum(s[1] for b in board_out for s in b[1])),
            ("unitsWithCouncilOffices", len(council_list)), ("councilOffices", sum(len(c[0]) for c in council_list)),
            ("dormant", sum(r[9] for r in out_rows)),
        ])
        totals.update({"rows": len(out_rows), "counties": len(counties), "boardOffices": index_states[code]["boardOffices"],
                       "councilOffices": index_states[code]["councilOffices"], "unitsWithCouncilOffices": len(council_list),
                       "countiesWithBoardOffices": len(board_out), "dormant": index_states[code]["dormant"]})
        for (cname, cid), n in zip(CATEGORIES, counts):
            totals[cid] += n

    index = OrderedDict([
        ("title", "U.S. local government directory"),
        ("workbook", OrderedDict([("file", SRC.name), ("sha256", sha), ("preparedBy", "Luke Wyatt, THE VOTE research, Dec 2026"),
                                  ("note", clean(guide.get("Directory coverage", "")))])),
        ("asOf", "2026-06-30"),
        ("sources", [
            OrderedDict([("id", "census"), ("name", "U.S. Census Bureau, 2026 Government Units Listing (Governments Units Survey)"),
                         ("url", "https://www.census.gov/data/datasets/2026/econ/gus/public-use-files.html"),
                         ("license", "Public domain (U.S. Government work)"), ("asOf", "2026-06-30"),
                         ("covers", "Every government and school-system record, its type, county area, website and activity.")]),
            OrderedDict([("id", "gazetteer"), ("name", "U.S. Census Bureau, 2026 Gazetteer files"),
                         ("url", "https://www.census.gov/geographies/reference-files/time-series/geo/gazetteer-files.2026.html"),
                         ("license", "Public domain (U.S. Government work)"), ("asOf", "2026"),
                         ("covers", "County names and county GEOIDs.")]),
            OrderedDict([("id", "whogoverns"), ("name", "WhoGoverns county government open data"),
                         ("url", "https://whogoverns.org/data"), ("license", "CC0 1.0 (public domain dedication)"),
                         ("asOf", "unknown"), ("covers", "County board office titles and seats, and county governing-body labels.")]),
            OrderedDict([("id", "civicpatch"), ("name", "CivicPatch open-data (municipal and county office titles)"),
                         ("url", "https://github.com/CivicPatch/open-data/tree/e46d650/data"), ("license", "CC0-1.0"),
                         ("asOf", "commit e46d650"), ("covers", "Local council office titles and each office's source link.")]),
        ]),
        ("categories", [OrderedDict([("id", cid), ("label", name)]) for name, cid in CATEGORIES]),
        ("totals", dict(totals)),
        ("states", index_states),
    ])
    (OUT / "index.json").write_text(json.dumps(index, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(json.dumps(dict(totals), indent=1))
    print(f"NACo-sourced governing-body labels left blank: {dropped_naco}")


if __name__ == "__main__":
    main()
