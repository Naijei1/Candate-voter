import { notFound } from "next/navigation";
import { Button, TextLink } from "@/components/ui";
import { PageShell, SourceFooter } from "@/components/layout";
import { AskChat } from "@/components/chat";
import { MemberCard } from "@/components/tv/Delegation";
import { ExploreLinks } from "@/components/tv/ExploreLinks";
import { FilerCard } from "@/components/tv/FilerCard";
import { SourceText } from "@/components/tv/SourceText";
import { campaignReceipts, nationalMoney } from "@/lib/nationalFinance";
import { PersonPortrait } from "@/components/tv/PersonPortrait";
import { dayLabel, regularSenateClass, SENATE_SPECIALS, statePath, type FederalStateConfig } from "@/lib/model";
import { CONGRESS_SOURCE, INCOMING, incomingFor, incomingPhase, memberForRace, type CongressMember, type IncomingSeat } from "@/lib/officials";
import { photoForIncomingSeat } from "@/lib/photos";
import { expectedContests } from "@/lib/stateContests";
import { federalRaceFor, federalRaceTitle, type FederalRace } from "@/lib/view";

const NY_DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" });

export function raceShape(raceId: string): { office: "senate" | "house"; district: string | null } {
  return raceId.includes("-senate-") ? { office: "senate", district: null } : { office: "house", district: raceId.slice(-2) };
}

function electionOver(now: Date, day: string): boolean {
  return NY_DAY.format(now) > day;
}

function officeCode(office: "senate" | "house"): "S" | "H" {
  return office === "senate" ? "S" : "H";
}

function filingCount(n: number): string {
  return n === 1 ? "1 filing in our records" : `${n} filings in our records`;
}

function holderFiled(holder: CongressMember, filers: FederalRace["candidates"]): boolean {
  return filers.some((person) => holder.fecIds.includes(person.id));
}

function listedForRace(raceId: string, state: FederalStateConfig): IncomingSeat | null {
  const shape = raceShape(raceId);
  const incoming = incomingFor(state.code);
  if (shape.office === "senate") {
    const cycle = Number(raceId.slice(0, 4));
    const senateClass = (SENATE_SPECIALS[cycle] ?? []).includes(state.code) ? 3 : regularSenateClass(cycle);
    return incoming.senators.find((seat) => seat.senateClass === senateClass) ?? null;
  }
  const district = Number(shape.district);
  return incoming.representatives.find((seat) => (seat.district ?? 0) === district) ?? null;
}

function listedNewcomer(raceId: string, state: FederalStateConfig, holders: CongressMember[], now: Date, over: boolean): IncomingSeat | null {
  if (!over) return null;
  if (incomingPhase(now).phase === "handed-over") return null;
  const seat = listedForRace(raceId, state);
  if (!seat || seat.kind !== "new" || !seat.name) return null;
  if (holders.some((holder) => holder.bioguide === seat.bioguide || holder.name === seat.name)) return null;
  return seat;
}

function districtNeighbors(state: FederalStateConfig, raceId: string): { prev: { href: string; label: string } | null; next: { href: string; label: string } | null } {
  const shape = raceShape(raceId);
  if (shape.office !== "house" || shape.district === "00") return { prev: null, next: null };
  const houses = expectedContests(state).filter((race) => race.office === "house" && race.district !== "00");
  const index = houses.findIndex((race) => race.raceId === raceId);
  const prev = index > 0 ? houses[index - 1] : null;
  const next = index >= 0 && index < houses.length - 1 ? houses[index + 1] : null;
  return {
    prev: prev?.district ? { href: `/races/${prev.raceId}`, label: `District ${Number(prev.district)}` } : null,
    next: next?.district ? { href: `/races/${next.raceId}`, label: `District ${Number(next.district)}` } : null,
  };
}

function emptyHolderCopy(now: Date): string {
  if (incomingPhase(now).phase === "sworn-in") return `The ${INCOMING.congress}th Congress has convened. We are updating our record for this seat.`;
  return "No current officeholder for this seat in our records.";
}

export function FederalRaceView({ raceId, state, found, holders, now }: { raceId: string; state: FederalStateConfig; found: FederalRace | "missing"; holders: CongressMember[]; now: Date }) {
  const shape = raceShape(raceId);
  const title = federalRaceTitle(shape, state.name);
  const over = electionOver(now, state.generalElection);
  const date = dayLabel(state.generalElection);
  const lede = over
    ? `Who holds this seat and who filed to run in ${state.cycle}. The general election was ${date}.`
    : `Who holds this seat and who filed to run in ${state.cycle}. General election: ${date}.`;
  const moneyRace = { state: state.code, office: officeCode(shape.office), cycle: state.cycle };
  const twoSenators = shape.office === "senate" && holders.length > 1;
  const heading = twoSenators ? "Current U.S. Senators" : "Current officeholder";
  const filers = found === "missing" ? [] : found.candidates;
  const missingHolder = found !== "missing" && holders.length === 1 && holders.some((holder) => !holderFiled(holder, filers));
  const prompts = ["Who holds this seat now?", "Who filed to run for this seat?"];
  const neighbors = districtNeighbors(state, raceId);
  const sourceHref = found !== "missing" && found.sourceUrl ? found.sourceUrl : "https://www.fec.gov/data/";
  const showMoney = holders.some((member) => campaignReceipts(member.fecIds, moneyRace) != null) || filers.some((person) => campaignReceipts([person.id], moneyRace) != null);
  const listed = listedNewcomer(raceId, state, holders, now, over);
  const listedPhoto = listed ? photoForIncomingSeat(listed) : null;
  return (
    <PageShell className="detail-page" title={title} crumbs={[{ href: statePath(state), label: state.name }, { label: title }]} lede={lede}>
      <p className="mt-4 race-jump"><Button variant="primary" href="#ask-race">Ask about this race</Button></p>
      <div className="race-layout grid gap-10 mt-2">
        <div className="min-w-0">
          <section className="mt-6" aria-labelledby="h-holder">
            <h2 id="h-holder" className="sec-t">{heading}</h2>
            {twoSenators ? <p className="sec-sub">We could not match this race to one seat.</p> : null}
            {holders.length ? <div className={holders.length > 1 ? "grid gap-4" : undefined}>{holders.map((member) => (
              <MemberCard key={member.bioguide} member={member} feature raised={campaignReceipts(member.fecIds, moneyRace)} />
            ))}</div> : <p>{emptyHolderCopy(now)}</p>}
            <p className="mt-3"><TextLink className="inline-flex items-center min-h-[44px]" href={`${statePath(state)}#delegation`}>{state.name} in Congress</TextLink></p>
          </section>
          {listed?.name ? (
            <section className="mt-8" aria-labelledby="h-listed">
              <h2 id="h-listed" className="sec-t">Listed for this seat</h2>
              <div className="flex items-start gap-3 mt-3">
                <PersonPortrait name={listed.name} photo={listedPhoto} width={48} height={60} />
                <p><b>{listed.name}</b>{listed.party ? ` · ${listed.party}` : ""}</p>
              </div>
            </section>
          ) : null}
          <section className="mt-8" aria-labelledby="h-filers">
            <div className="sec-head">
              <div>
                <h2 id="h-filers" className="sec-t">Who filed to run</h2>
                <p className="sec-sub">People who filed FEC Form 2 for this seat. A filing does not mean a person {over ? "was" : "is"} on the ballot.</p>
              </div>
              {found !== "missing" ? <p className="muted">{filingCount(filers.length)}</p> : null}
            </div>
            {found === "missing" ? <p>The FEC filing records for this race did not load. Try again shortly.</p> : filers.length ? (
              <ul className="filer-grid" role="list">
                {filers.map((person) => (
                  <FilerCard key={person.id} person={person} state={state.code} title={title} raised={campaignReceipts([person.id], moneyRace)} officeholder={holders.some((holder) => holder.fecIds.includes(person.id))} />
                ))}
              </ul>
            ) : <p>No FEC Form 2 filings for this seat in our records.</p>}
            {missingHolder ? <p className="mt-3">The current officeholder is not in this list. Our filing records may be incomplete.</p> : null}
          </section>
          <ExploreLinks state={state} prev={neighbors.prev} next={neighbors.next} />
          <SourceFooter>
            Sources:{" "}
            <SourceText href={sourceHref}>Federal Election Commission (FEC) Form 2 filings</SourceText>
            {showMoney ? <>{"; "}<SourceText href={nationalMoney().sourceUrl}>FEC candidate totals</SourceText></> : null}
            {"; "}
            <SourceText href={CONGRESS_SOURCE.href}>{CONGRESS_SOURCE.name}</SourceText>
            {"; "}
            <TextLink href="/sources#credits">Photo credits</TextLink>
            {" · "}
            <TextLink href="/sources">All sources</TextLink>
          </SourceFooter>
        </div>
        <aside id="ask-race" className="rounded-card" aria-label="Ask about this race">
          <AskChat raceId={raceId} place={title} prompts={prompts} state={state.code} />
        </aside>
      </div>
    </PageShell>
  );
}

export async function FederalRacePage({ raceId, state }: { raceId: string; state: FederalStateConfig }) {
  const found = await federalRaceFor(state, raceId);
  if (found === null) notFound();
  return <FederalRaceView raceId={raceId} state={state} found={found} holders={memberForRace(raceId)} now={new Date()} />;
}
