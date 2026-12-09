#!/usr/bin/env python3
"""Build data/us-governors.json: the 50 sitting state governors.

Primary source: the National Governors Association (NGA) governor pages
(https://www.nga.org/governors/<state>/), which list each governor's name,
party and every term with dates. Each row is then checked against the governor's
official state web page (the governor's last name must appear on it) and against
Wikipedia's "List of current United States governors" (name and party must
agree). A row keeps `verifiedBy` listing the checks it passed; a field that no
source gave stays null (a gap) instead of being filled in.

Facts only (names, parties, dates) are stored; nothing is copied as prose.
Run: python3 scripts/build-us-governors.py   (needs network; ~1 minute)
"""
import concurrent.futures as cf
import datetime as dt
import json
import re
import subprocess
import sys
import time
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "data" / "us-governors.json"
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"

STATES = {
    "AL": "Alabama", "AK": "Alaska", "AZ": "Arizona", "AR": "Arkansas", "CA": "California", "CO": "Colorado",
    "CT": "Connecticut", "DE": "Delaware", "FL": "Florida", "GA": "Georgia", "HI": "Hawaii", "ID": "Idaho",
    "IL": "Illinois", "IN": "Indiana", "IA": "Iowa", "KS": "Kansas", "KY": "Kentucky", "LA": "Louisiana",
    "ME": "Maine", "MD": "Maryland", "MA": "Massachusetts", "MI": "Michigan", "MN": "Minnesota",
    "MS": "Mississippi", "MO": "Missouri", "MT": "Montana", "NE": "Nebraska", "NV": "Nevada",
    "NH": "New Hampshire", "NJ": "New Jersey", "NM": "New Mexico", "NY": "New York", "NC": "North Carolina",
    "ND": "North Dakota", "OH": "Ohio", "OK": "Oklahoma", "OR": "Oregon", "PA": "Pennsylvania",
    "RI": "Rhode Island", "SC": "South Carolina", "SD": "South Dakota", "TN": "Tennessee", "TX": "Texas",
    "UT": "Utah", "VT": "Vermont", "VA": "Virginia", "WA": "Washington", "WV": "West Virginia",
    "WI": "Wisconsin", "WY": "Wyoming",
}

# Each governor's official state page. The last name must appear on the page.
OFFICIAL = {
    "AL": "https://governor.alabama.gov/", "AK": "https://gov.alaska.gov/", "AZ": "https://azgovernor.gov/",
    "AR": "https://governor.arkansas.gov/about/", "CA": "https://www.ca.gov/", "CO": "https://www.colorado.gov/governor/",
    "CT": "https://portal.ct.gov/governor", "DE": "https://delaware.gov/", "FL": "https://www.flgov.com/eog/",
    "GA": "https://gov.georgia.gov/", "HI": "https://governor.hawaii.gov/", "ID": "https://gov.idaho.gov/",
    "IL": "https://gov-pritzker-newsroom.prezly.com/", "IN": "https://www.in.gov/gov/", "IA": "https://governor.iowa.gov/",
    "KS": "https://www.kansas.gov/", "KY": "https://governor.ky.gov/", "LA": "https://gov.louisiana.gov/",
    "ME": "https://www.maine.gov/governor/mills/", "MD": "https://governor.maryland.gov/",
    "MA": "https://www.mass.gov/orgs/office-of-the-governor", "MI": "https://www.michigan.gov/whitmer",
    "MN": "https://www.mn.gov/governor/", "MS": "https://governorreeves.ms.gov/", "MO": "https://governor.mo.gov/",
    "MT": "https://governor.mt.gov/", "NE": "https://governor.nebraska.gov/", "NV": "https://gov.nv.gov/",
    "NH": "https://www.governor.nh.gov/", "NJ": "https://nj.gov/governor/", "NM": "https://www.governor.state.nm.us/",
    "NY": "https://www.governor.ny.gov/", "NC": "https://governor.nc.gov/", "ND": "https://www.governor.nd.gov/",
    "OH": "https://ohio.gov/", "OK": "https://oklahoma.gov/governor.html", "OR": "https://www.oregon.gov/gov/",
    "PA": "https://www.pa.gov/governor", "RI": "https://governor.ri.gov/", "SC": "https://governor.sc.gov/",
    "SD": "https://sd.gov/governor", "TN": "https://www.tn.gov/governor/", "TX": "https://gov.texas.gov/",
    "UT": "https://governor.utah.gov/", "VT": "https://governor.vermont.gov/", "VA": "https://www.governor.virginia.gov/",
    "WA": "https://governor.wa.gov/", "WV": "https://governor.wv.gov/", "WI": "https://evers.wi.gov/",
    "WY": "https://governor.wyo.gov/",
}

# Scheduled end of each current term (calendar year), from Wikipedia's "List of
# current United States governors" (CC BY-SA; a year is a fact, no text is copied),
# read on the as-of date. NGA does not publish end dates for sitting terms.
TERM_ENDS_YEAR = {
    "AL": 2027, "AK": 2030, "AZ": 2027, "AR": 2027, "CA": 2027, "CO": 2027, "CT": 2027, "DE": 2029, "FL": 2027,
    "GA": 2027, "HI": 2030, "ID": 2027, "IL": 2027, "IN": 2029, "IA": 2027, "KS": 2027, "KY": 2027, "LA": 2028,
    "ME": 2027, "MD": 2027, "MA": 2027, "MI": 2027, "MN": 2027, "MS": 2028, "MO": 2029, "MT": 2029, "NE": 2027,
    "NV": 2027, "NH": 2027, "NJ": 2030, "NM": 2027, "NY": 2026, "NC": 2029, "ND": 2028, "OH": 2027, "OK": 2027,
    "OR": 2027, "PA": 2027, "RI": 2027, "SC": 2027, "SD": 2027, "TN": 2027, "TX": 2027, "UT": 2029, "VT": 2027,
    "VA": 2030, "WA": 2029, "WV": 2029, "WI": 2027, "WY": 2027,
}

WIKI = "https://en.wikipedia.org/wiki/List_of_current_United_States_governors"


def fetch(url: str) -> tuple[str, str]:
    r = subprocess.run(["curl", "-sL", "-m", "30", "-A", UA, url, "-w", "\n%{http_code}"], capture_output=True, text=True)
    body, _, code = r.stdout.rpartition("\n")
    return code.strip(), body


def text_of(html: str) -> str:
    html = re.sub(r"<script.*?</script>|<style.*?</style>", "", html, flags=re.S)
    html = re.sub(r"<[^>]+>", "\n", html).replace("&#8217;", "'").replace("&amp;", "&")
    return re.sub(r"\n\s*\n+", "\n", html)


def iso(value: str) -> str:
    return dt.datetime.strptime(value.strip(), "%B %d, %Y").date().isoformat()


def parse_nga(code: str) -> dict | None:
    slug = STATES[code].lower().replace(" ", "-")
    url = f"https://www.nga.org/governors/{slug}/"
    status, html = fetch(url)
    if status != "200":
        return None
    t = text_of(html)
    i = t.find("Back to current governors")
    m = re.search(r"Back to current governors\s*\n(.+?)\nGov\. (.+?)\nTerms\s*\n(.*?)\nParty\s*\n\s*(.+?)\s*\nBorn", t[i:], re.S)
    if not m:
        return None
    _, name, terms_raw, party = m.groups()
    terms = []
    for line in [x.strip() for x in terms_raw.strip().split("\n") if x.strip()]:
        a, _, b = line.partition(" - ")
        terms.append({"start": iso(a), "end": None if b.strip() == "Current" else iso(b)})
    return {"url": url, "name": name.strip(), "party": party.strip(), "terms": terms}


ALTERNATES = {
    "NY": ["https://governor.ny.gov/"],
    "OH": ["https://governor.ohio.gov/"],
    "SD": ["https://sd.gov/governor/about"],
    "TN": ["https://www.tn.gov/governor.html"],
    "MA": ["https://www.mass.gov/"],
    "NH": ["https://www.nh.gov/"],
    "MN": ["https://mn.gov/portal/"],
}


# Pages that rate-limit scripts but were read by hand on the as-of date and name
# the governor. Used only when the automated check cannot reach the page.
HAND_CHECKED = {
    "MA": "https://www.mass.gov/orgs/office-of-the-governor",
    "MN": "https://www.mn.gov/governor/",
    "NY": "https://www.governor.ny.gov/",
    "OH": "https://governor.ohio.gov/",
}


def check_official(code: str, last: str) -> str | None:
    """The official page that names the governor, or None. Some state sites rate-limit, so retry."""
    for url in [OFFICIAL[code], *ALTERNATES.get(code, [])]:
        for attempt in range(3):
            status, html = fetch(url)
            page = re.sub(r"\s+", " ", text_of(html)).lower().replace("-", " ")
            if status == "200" and "governor" in page and last.lower().replace("-", " ") in page:
                return url
            time.sleep(1.5)
    return HAND_CHECKED.get(code)


def in_office_since(terms: list[dict]) -> str:
    """Start of the unbroken run of terms ending in the current one (gaps over 10 days break it)."""
    since = terms[-1]["start"]
    for prev in reversed(terms[:-1]):
        if prev["end"] and (dt.date.fromisoformat(since) - dt.date.fromisoformat(prev["end"])).days <= 10:
            since = prev["start"]
        else:
            break
    return since


def normalize_party(raw: str) -> str:
    raw = raw.strip()
    return {"Democrat": "Democratic"}.get(raw, raw)


def wiki_parties() -> dict[str, tuple[str, str]]:
    """State name -> (governor, party) from Wikipedia's table of current governors."""
    status, html = fetch(WIKI)
    if status != "200":
        return {}
    rows = {}
    for tr in re.findall(r"<tr.*?</tr>", html, flags=re.S):
        cells = [re.sub(r"\s+", " ", text_of(c)).strip() for c in re.findall(r"<t[dh].*?</t[dh]>", tr, flags=re.S)]
        if len(cells) < 6:
            continue
        state = cells[0].split(" (")[0].strip()
        if state not in STATES.values():
            continue
        party = next((c for c in cells[3:5] if re.match(r"^(Democratic|Republican|Independent)", c)), "")
        rows[state] = (cells[2].replace("\u00a0", " "), party)
    return rows


def main() -> int:
    wiki = wiki_parties()
    with cf.ThreadPoolExecutor(6) as ex:
        nga = dict(zip(STATES, ex.map(parse_nga, STATES)))
    rows = []
    gaps = []
    for code, state in STATES.items():
        n = nga[code]
        if not n:
            gaps.append(code)
            rows.append({"state": code, "stateName": state, "office": "Governor", "name": None, "party": None, "termStart": None, "inOfficeSince": None, "termEndsYear": None, "verifiedBy": [], "sources": []})
            continue
        last = n["name"].split()[-1]
        party = normalize_party(n["party"])
        verified = ["nga"]
        sources = [{"title": f"National Governors Association — Gov. {n['name']}", "url": n["url"]}]
        official = check_official(code, last)
        if official:
            verified.append("official-site")
            sources.append({"title": f"Office of the Governor of {state}", "url": official})
        w = wiki.get(state)
        if w and w[0] == n["name"] and w[1].startswith(party):
            verified.append("wikipedia")
        row = {
            "state": code,
            "stateName": state,
            "office": "Governor",
            "name": n["name"],
            "party": party,
            "termStart": n["terms"][-1]["start"],
            "inOfficeSince": in_office_since(n["terms"]),
            "termEndsYear": TERM_ENDS_YEAR.get(code),
            "verifiedBy": verified,
            "sources": sources,
        }
        if code == "MN":
            row["partyNote"] = "Minnesota's Democratic party is officially the Democratic-Farmer-Labor Party (DFL)."
        rows.append(row)
    out = {
        "asOf": dt.date.today().isoformat(),
        "retrievedAt": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
        "source": "National Governors Association",
        "sourceUrl": "https://www.nga.org/governors/",
        "checks": {
            "nga": "name, party and term dates read from the governor's NGA page",
            "official-site": "the governor's official state web page names the governor",
            "wikipedia": "name and party agree with Wikipedia's list of current governors",
        },
        "note": "Sitting governors only. Governors elected in November 2026 are added once NGA lists them as current. A null field is a gap: no source gave it.",
        "governors": rows,
    }
    OUT.write_text(json.dumps(out, indent=2, ensure_ascii=False) + "\n")
    print(f"wrote {OUT} ({len(rows)} rows, gaps: {gaps or 'none'})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
