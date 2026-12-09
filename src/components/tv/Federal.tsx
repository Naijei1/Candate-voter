import Link from "next/link";
import { ExtLink } from "@/components/tv/ExtLink";
import { CommitteeRoles, CommitteeSourceLine, SocialLinks, SocialSourceLine } from "@/components/tv/Congress";
import { CONGRESS_SOURCE, seatLabel, type Delegation } from "@/lib/congress/officeholders";
import type { CongressMember } from "@/lib/congress/legislators";
import { dayLabel } from "@/lib/format";
import type { FederalRace, FederalRecords } from "@/lib/tv/federal";

function partyClass(party: string): string {
  if (/^democrat/i.test(party)) return " dem";
  if (/^republican/i.test(party)) return " rep";
  return "";
}

function Member({ member }: { member: CongressMember }) {
  return (
    <li className={`dg-m${partyClass(member.party)}`}>
      <b>{member.name}</b>
      <span>
        {seatLabel(member)} · {member.party}
      </span>
      <span className="sm">Term ends {dayLabel(member.termEnd)}</span>
      {member.url ? (
        <ExtLink className="xl" href={member.url} icon>
          Official website
        </ExtLink>
      ) : null}
      <SocialLinks name={member.name} social={member.social} />
      <CommitteeRoles bioguide={member.bioguide} name={member.name} />
    </li>
  );
}

/** Current U.S. Senators and Representatives, from the weekly congress-legislators sync. */
export function DelegationList({ delegation, stateName, headingId = "h-dg" }: { delegation: Delegation; stateName: string; headingId?: string }) {
  return (
    <section className="sec" aria-labelledby={headingId} id="delegation">
      <div className="sec-head">
        <div>
          <h2 id={headingId} className="sec-t">
            {stateName} in Congress now
          </h2>
          <p className="sec-sub">
            {delegation.senators.length} U.S. Senators and {delegation.representatives.length} U.S. Representatives serving today.
          </p>
        </div>
      </div>
      <ul className="dg-l" role="list">
        {delegation.senators.map((member) => (
          <Member key={member.bioguide} member={member} />
        ))}
        {delegation.representatives.map((member) => (
          <Member key={member.bioguide} member={member} />
        ))}
        {delegation.vacantDistricts.map((code) => (
          <li key={code} className="dg-m">
            <b>{code === "00" ? "At-large seat" : `District ${Number(code)}`}</b>
            <span>No current member in our records.</span>
          </li>
        ))}
      </ul>
      <p className="src">
        Source:{" "}
        <ExtLink className="xl" href={CONGRESS_SOURCE.href} icon>
          {CONGRESS_SOURCE.name}
        </ExtLink>{" "}
        (public domain), checked {dayLabel(CONGRESS_SOURCE.retrievedAt.slice(0, 10))}.
      </p>
      <SocialSourceLine />
      <CommitteeSourceLine />
    </section>
  );
}

export function FederalRaceRow({ race }: { race: FederalRace }) {
  return (
    <li className="fr-r">
      <div className="fr-h">
        <Link href={`/races/${race.raceId}`}>
          <b>{race.title}</b>
        </Link>
        <span className="sm">{race.empty ? "No FEC Form 2 filing in our records yet" : `${race.candidates.length} filed with the FEC`}</span>
      </div>
      {race.candidates.length ? (
        <ul className="fr-c" role="list">
          {race.candidates.map((person) => (
            <li key={person.id}>
              {person.fecUrl ? (
                <ExtLink className="xl" href={person.fecUrl}>
                  {person.name}
                </ExtLink>
              ) : (
                person.name
              )}{" "}
              <span className={`fr-p${partyClass(person.party)}`}>{person.party}</span>
              {person.writeIn ? <span className="sm"> · write-in</span> : null}
            </li>
          ))}
        </ul>
      ) : null}
    </li>
  );
}

/** Senate and House races from FEC Form 2 rows. A failed read says the record is missing. */
export function FederalRaces({ records, stateName, cycle }: { records: FederalRecords; stateName: string; cycle: number }) {
  return (
    <section className="sec" aria-labelledby="h-fr" id="races">
      <div className="sec-head">
        <div>
          <h2 id="h-fr" className="sec-t">
            {stateName} federal races, {cycle}
          </h2>
          <p className="sec-sub">People who filed FEC Form 2 to run. A filing is not the same as being on the ballot.</p>
        </div>
      </div>
      {records.status === "ok" ? (
        <>
          <ul className="fr-l" role="list">
            {records.races.map((race) => (
              <FederalRaceRow key={race.raceId} race={race} />
            ))}
          </ul>
          <p className="src">
            Source:{" "}
            <ExtLink className="xl" href="https://www.fec.gov/data/" icon>
              Federal Election Commission (FEC)
            </ExtLink>{" "}
            Form 2 filings{records.refreshedAt ? `, refreshed ${dayLabel(records.refreshedAt.slice(0, 10))}` : ""}.
          </p>
        </>
      ) : (
        <p className="em-soon">
          <span className="soon">Coming next</span> The FEC filing records for {stateName} did not load. Try again shortly.
        </p>
      )}
      <p className="em-soon">
        <span className="soon">Coming next</span> The certified {stateName} ballot, from the state election office.
      </p>
    </section>
  );
}
