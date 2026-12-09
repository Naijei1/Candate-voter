import { FUNDING_PARTS, type FundingPart } from "@/lib/finance/breakdown";
import { shortMoney } from "@/lib/finance/model";
import { dayLabel } from "@/lib/format";
import { stateMap } from "@/lib/geo/state-maps";
import { kyStatewide } from "@/lib/site/ky-statewide";
import { profileFor } from "@/lib/site/profiles";
import { stanceIssues, stancesFor } from "@/lib/site/stances";
import { stateConfig, type FullStateConfig, type StateConfig } from "@/lib/states";
import { latestFiling } from "./featured";
import { lastName, partyInfo, type PartyKey } from "./party";
import { allPeople, allRaces, defaultPair, type PersonView, type RaceView } from "./people";
import { outsideFor, type OutsideRow } from "./race-extra";
import { isWinner } from "./results-gate";
import { shortLine } from "./short-line";

/** A candidate as the homepage shows them: name, party, photo, link. Plain data for client islands. */
export type HomePerson = {
  id: string;
  name: string;
  last: string;
  party: PartyKey;
  partyTag: string;
  photo: string | null;
  won: boolean;
  href: string;
};

export function homePerson(person: PersonView): HomePerson {
  return {
    id: person.id,
    name: person.name,
    last: lastName(person.name),
    party: person.party.key,
    partyTag: person.party.tag,
    photo: person.photo?.small ?? person.photo?.src ?? null,
    won: isWinner(person.raceId, person.name),
    href: `/candidates/${person.id}`,
  };
}

/** Republican and Democratic keep their own colour; everyone else reads as neutral. */
export function partyFill(key: PartyKey): "rep" | "dem" | "oth" {
  return key === "rep" || key === "dem" ? key : "oth";
}

function winnerParty(race: RaceView): PartyKey | null {
  return race.people.find((person) => isWinner(race.raceId, person.name))?.party.key ?? null;
}

// ---------------------------------------------------------------- election map

export type MapDistrict = {
  code: string;
  number: number;
  d: string;
  labelX: number;
  labelY: number;
  small: boolean;
  /** Party of the winner, when results are visible. */
  fill: "rep" | "dem" | "oth" | null;
  raceId: string | null;
  title: string;
  people: HomePerson[];
};

export type MapOfficer = { id: string; office: string; name: string; party: PartyKey; partyTag: string; photo: string | null; term: string; site: string };

export type MapCounty = { fips: string; name: string; d: string; districts: number[]; clerkUrl: string | null };

export type ElectionMapData = {
  state: { code: string; name: string; href: string; houseDistricts: number; counties: number; cycle: number };
  districtViewBox: string;
  districts: MapDistrict[];
  senate: { raceId: string; title: string; subtitle: string | null; people: HomePerson[]; fill: "rep" | "dem" | "oth" | null } | null;
  senators: MapOfficer[];
  officers: MapOfficer[];
  countyViewBox: string;
  counties: MapCounty[];
};

function officer(row: ReturnType<typeof kyStatewide>["officers"][number]): MapOfficer {
  const party = partyInfo(row.party);
  return { id: row.id, office: row.office, name: row.name, party: party.key, partyTag: party.tag, photo: row.photo?.src ?? null, term: row.term, site: row.officialSite };
}

export function electionMapData(state: FullStateConfig = stateConfig()): ElectionMapData {
  const map = stateMap(state.code);
  const races = allRaces(state);
  const house = races.filter((race) => race.office === "house");
  const senateRace = races.find((race) => race.office === "senate") ?? null;
  const compact = new Set<string>(state.mapHints.compactLabelDistricts);
  const statewide = kyStatewide();
  return {
    state: { code: state.code, name: state.name, href: `/states/${state.slug}`, houseDistricts: state.houseDistricts, counties: map.counties.length, cycle: state.cycle },
    districtViewBox: map.districtViewBox,
    districts: map.districts.map((district) => {
      const race = house.find((item) => item.district === district.code) ?? null;
      const party = race ? winnerParty(race) : null;
      return {
        ...district,
        small: compact.has(district.code),
        fill: party ? partyFill(party) : null,
        raceId: race?.raceId ?? null,
        title: race?.title ?? `U.S. House District ${district.number}`,
        people: race ? race.people.map(homePerson) : [],
      };
    }),
    senate: senateRace
      ? {
          raceId: senateRace.raceId,
          title: senateRace.title,
          subtitle: senateRace.subtitle,
          people: senateRace.people.map(homePerson),
          fill: winnerParty(senateRace) ? partyFill(winnerParty(senateRace)!) : null,
        }
      : null,
    senators: statewide.senators.map(officer),
    officers: statewide.officers.map(officer),
    countyViewBox: map.viewBox,
    counties: map.counties.map(({ fips, name, d, districts, clerkUrl }) => ({ fips, name, d, districts, clerkUrl })),
  };
}

// ---------------------------------------------------------------- money

export type MoneyTotals = {
  raised: number;
  spent: number;
  cash: number;
  outside: number;
  outsideCandidates: number;
  campaigns: number;
  through: string | null;
};

function funded(people: readonly PersonView[]): PersonView[] {
  return people.filter((person) => person.funding?.status === "ok" && (person.funding.receipts ?? 0) > 0);
}

/** Sums across every Kentucky federal campaign with an FEC report this cycle. */
export function moneyTotals(): MoneyTotals {
  const people = funded(allPeople());
  const outside = allPeople()
    .map(outsideFor)
    .filter((row): row is OutsideRow => row != null);
  const ends = people.map((person) => person.funding?.coverageEnd).filter((value): value is string => Boolean(value)).sort();
  return {
    raised: people.reduce((sum, person) => sum + (person.funding?.receipts ?? 0), 0),
    spent: people.reduce((sum, person) => sum + (person.funding?.disbursements ?? 0), 0),
    cash: people.reduce((sum, person) => sum + (person.funding?.cash ?? 0), 0),
    outside: outside.reduce((sum, row) => sum + row.support + row.oppose, 0),
    outsideCandidates: outside.length,
    campaigns: people.length,
    through: ends.at(-1) ?? null,
  };
}

export type DonorSlice = { key: FundingPart; label: string; amount: number; share: number };

/** Where all that money came from, by FEC category. */
export function donorMix(): DonorSlice[] {
  const people = funded(allPeople());
  const totals = FUNDING_PARTS.map((part) => ({ part, amount: people.reduce((sum, person) => sum + Math.max(0, person.funding?.[part.key] ?? 0), 0) }));
  const all = totals.reduce((sum, row) => sum + row.amount, 0) || 1;
  return totals.map(({ part, amount }) => ({ key: part.key, label: part.label, amount, share: amount / all }));
}

export type SpendRow = { person: HomePerson; raised: number; spent: number; cash: number };

/** Raised and spent for the two best-funded candidates in a race. */
export function raisedVsSpent(race: RaceView): SpendRow[] {
  return funded(race.people)
    .sort((a, b) => (b.funding?.receipts ?? 0) - (a.funding?.receipts ?? 0))
    .slice(0, 2)
    .map((person) => ({ person: homePerson(person), raised: person.funding?.receipts ?? 0, spent: person.funding?.disbursements ?? 0, cash: person.funding?.cash ?? 0 }));
}

export type OutsideLine = { person: HomePerson; race: string; support: number; oppose: number; sourceUrl: string };

/** Candidates with the most outside spending for or against them. FEC lists totals by candidate, not by spender. */
export function topOutside(limit = 3): OutsideLine[] {
  const races = new Map(allRaces().map((race) => [race.raceId, race.short]));
  return allPeople()
    .map(outsideFor)
    .filter((row): row is OutsideRow => row != null)
    .sort((a, b) => b.support + b.oppose - (a.support + a.oppose))
    .slice(0, limit)
    .map((row) => ({ person: homePerson(row.person), race: races.get(row.person.raceId) ?? "", support: row.support, oppose: row.oppose, sourceUrl: row.sourceUrl }));
}

export type TickerItem = { key: string; name: string; party: PartyKey; race: string; text: string };

/** One line per funded campaign, largest first, then outside money. Every figure is from an FEC report. */
export function moneyTicker(): TickerItem[] {
  const races = new Map(allRaces().map((race) => [race.raceId, race.short]));
  const campaigns = funded(allPeople())
    .sort((a, b) => (b.funding?.receipts ?? 0) - (a.funding?.receipts ?? 0))
    .map((person) => ({
      key: `c-${person.id}`,
      name: person.name,
      party: person.party.key,
      race: races.get(person.raceId) ?? "",
      text: `raised ${shortMoney(person.funding?.receipts ?? 0)} · cash on hand ${shortMoney(person.funding?.cash ?? 0)}`,
    }));
  const outside = topOutside(4).map((row) => ({
    key: `o-${row.person.id}`,
    name: row.person.name,
    party: row.person.party,
    race: row.race,
    text: `outside groups: ${shortMoney(row.support)} for, ${shortMoney(row.oppose)} against`,
  }));
  return [...campaigns, ...outside];
}

// ---------------------------------------------------------------- races to watch

export type WatchCard = {
  raceId: string;
  title: string;
  tag: string;
  pair: [HomePerson, HomePerson];
  reason: string;
  raised: number;
  candidates: number;
};

function openSeat(race: RaceView): boolean {
  return !race.people.some((person) => person.holdsOffice);
}

/** Every race with two funded candidates, open seats first, then by money raised. Reasons are facts from our records. */
export function racesToWatch(state: StateConfig = stateConfig()): WatchCard[] {
  return allRaces(state)
    .flatMap((race) => {
      const pair = defaultPair(race);
      if (!pair) return [];
      const raised = funded(race.people).reduce((sum, person) => sum + (person.funding?.receipts ?? 0), 0);
      const outside = race.people.map(outsideFor).reduce((sum, row) => sum + (row ? row.support + row.oppose : 0), 0);
      const holder = race.people.find((person) => person.holdsOffice);
      const parts = [openSeat(race) ? (race.note ?? "Open seat.") : `${holder?.name ?? "The incumbent"} ran again.`, `Candidates raised ${shortMoney(raised)}.`];
      if (outside > 0) parts.push(`Outside groups spent ${shortMoney(outside)}.`);
      return [
        {
          raceId: race.raceId,
          title: race.title,
          tag: openSeat(race) ? "Open seat" : "Incumbent ran",
          pair: [homePerson(pair[0]), homePerson(pair[1])] as [HomePerson, HomePerson],
          reason: parts.join(" "),
          raised,
          candidates: race.people.length,
        },
      ];
    })
    .sort((a, b) => Number(b.tag === "Open seat") - Number(a.tag === "Open seat") || b.raised - a.raised);
}

// ---------------------------------------------------------------- compare

export type CompareSide = { text: string; full: string; source: { label: string; url: string } } | null;

function side(personId: string, issueId: string): CompareSide {
  const stance = stancesFor(personId).find((row) => row.issueId === issueId);
  if (!stance) return null;
  return { text: shortLine(stance.text).short, full: stance.text, source: { label: stance.sourceName, url: stance.sourceUrl } };
}

function withSite(person: PersonView): HomePerson & { site: string | null } {
  return { ...homePerson(person), site: profileFor(person.id).website?.url ?? null };
}

export type CompareRace = { raceId: string; title: string; people: Array<HomePerson & { site: string | null }>; stances: Record<string, Record<string, CompareSide>> };

/** Every race with at least two candidates, with each candidate's sourced statement per issue. */
export function compareRaces(state: StateConfig = stateConfig()): { issues: Array<{ id: string; label: string }>; races: CompareRace[] } {
  const issues = stanceIssues();
  const races = allRaces(state)
    .filter((race) => race.people.length >= 2)
    .map((race) => {
      const pair = defaultPair(race);
      const ordered = pair ? [...pair, ...race.people.filter((person) => person.id !== pair[0].id && person.id !== pair[1].id)] : race.people;
      return {
        raceId: race.raceId,
        title: race.title,
        people: ordered.map(withSite),
        stances: Object.fromEntries(ordered.map((person) => [person.id, Object.fromEntries(issues.map((issue) => [issue.id, side(person.id, issue.id)]))])),
      };
    });
  return { issues: issues.map(({ id, label }) => ({ id, label })), races };
}

// ---------------------------------------------------------------- affects me

export type ZipRace = { raceId: string; title: string; people: Array<{ name: string; partyTag: string; won: boolean }> };

/** Race titles and candidates keyed by race id, for showing a ZIP or location match without another request. */
export function zipRaceIndex(state: StateConfig = stateConfig()): Record<string, ZipRace> {
  return Object.fromEntries(
    allRaces(state).map((race) => [
      race.raceId,
      { raceId: race.raceId, title: race.title, people: race.people.map((person) => ({ name: person.name, partyTag: person.party.tag, won: isWinner(race.raceId, person.name) })) },
    ]),
  );
}

export type AlertExample = { kind: string; text: string; date: string | null; href: string };

/** The alerts THE VOTE sends today, each with the newest real example we hold. */
export function alertExamples(): AlertExample[] {
  const filing = latestFiling();
  const rows: AlertExample[] = [];
  if (filing) {
    rows.push({
      kind: "New FEC report",
      text: `${filing.person.name} filed a campaign finance report.`,
      date: dayLabel(filing.report.receiptDate.slice(0, 10)),
      href: `/races/${filing.raceId}?tab=money`,
    });
  }
  return rows;
}
