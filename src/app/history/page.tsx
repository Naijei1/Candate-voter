import type { Metadata } from "next";
import Link from "next/link";
import { Crumbs } from "@/components/tv/bits";
import { ExtLink } from "@/components/tv/ExtLink";
import { dayLabel } from "@/lib/format";
import {
  basisLabel,
  chamberControlLabel,
  congresses,
  congressStatus,
  congressYears,
  HISTORY_SOURCES,
  historyPartyKey,
  ordinal,
  presidents,
  seatsLine,
  termLabel,
  vicePresidents,
  vicePresidentsOf,
  type Chamber,
  type CongressRow,
} from "@/lib/history/us-history";

export const metadata: Metadata = {
  alternates: { canonical: "/history" },
  title: "History: presidents and Congress",
  description: "Every U.S. president and vice president since 1789, and which party held the Senate and the House in each Congress.",
};
export const revalidate = 3600;

function Tag({ label }: { label: string }) {
  return <span className={`ptag sm ${historyPartyKey(label)}`}>{label}</span>;
}

function ChamberCell({ chamber, incoming }: { chamber: Chamber; incoming?: boolean }) {
  const basis = basisLabel(chamber);
  return (
    <>
      {chamber.control ? <Tag label={chamber.control} /> : <span className="hist-sub">{chamberControlLabel(chamber)}</span>}
      <span className="hist-sub">{seatsLine(chamber)}</span>
      {basis ? <span className="hist-sub">{basis}</span> : null}
      {chamber.controlNote && !incoming ? <span className="hist-sub">{chamber.controlNote}</span> : null}
    </>
  );
}

function CongressTableRow({ row, now }: { row: CongressRow; now: Date }) {
  const status = congressStatus(row, now);
  const incoming = status === "incoming";
  return (
    <tr id={`congress-${row.number}`}>
      <th scope="row">
        {ordinal(row.number)}
        <span className="hist-sub">
          {congressYears(row)}
          {status === "current" ? " (now)" : ""}
        </span>
        {incoming ? <span className="hist-sub">Starts {dayLabel(row.start)}.{row.unofficial ? " Race calls as of Dec. 3, 2026, unofficial until certified." : ""}</span> : null}
      </th>
      <td data-label="Senate">
        <ChamberCell chamber={row.senate} incoming={incoming && row.unofficial === true} />
      </td>
      <td data-label="House">
        <ChamberCell chamber={row.house} incoming={incoming && row.unofficial === true} />
      </td>
      <td data-label="President at the start">{row.presidentAtStart ?? "No president yet"}</td>
    </tr>
  );
}

export default function HistoryPage() {
  const presidentRows = presidents();
  const vpRows = vicePresidents();
  const congressRows = [...congresses()].reverse();
  const now = new Date();
  const senate = HISTORY_SOURCES.senate;
  const house = HISTORY_SOURCES.house;
  return (
    <div className="wrap">
      <Crumbs items={[{ href: "/", label: "Home" }, { label: "History" }]} />
      <h1 className="t-h1 pt">History: presidents and Congress</h1>
      <p className="lede">
        Every president and vice president since 1789, and which party held the Senate and the House in each Congress. Ask the <Link href="/ask">AI Tool</Link> about any of them.
      </p>
      <nav className="jump" aria-label="On this page">
        <a href="#presidents">Presidents</a>
        <a href="#vice-presidents">Vice presidents</a>
        <a href="#congress">Congress by Congress</a>
      </nav>

      <section className="sec" id="presidents">
        <div className="sec-head">
          <div>
            <h2 id="h-pres" className="sec-t">
              Presidents
            </h2>
          </div>
        </div>
        <div className="tscroll" role="region" aria-labelledby="h-pres" tabIndex={0}>
          <table className="tbl hist-t">
            <caption className="sr">Presidents of the United States, 1789 to now</caption>
            <thead>
              <tr>
                <th scope="col" className="hist-no">
                  No.
                </th>
                <th scope="col">President</th>
                <th scope="col">Party</th>
                <th scope="col">Term</th>
                <th scope="col">Vice president</th>
              </tr>
            </thead>
            <tbody>
              {presidentRows.map((row) => (
                <tr key={row.number} id={`president-${row.number}`}>
                  <td className="num hist-no">{row.number}</td>
                  <th scope="row">
                    <span className="hist-n">{row.number}. </span>
                    {row.name}
                  </th>
                  <td data-label="Party">{row.party}</td>
                  <td className="num" data-label="Term">
                    {termLabel(row)}
                    <span className="hist-sub">
                      {dayLabel(row.start)} to {row.end ? dayLabel(row.end) : "now"}
                    </span>
                  </td>
                  <td data-label="Vice president">{vicePresidentsOf(row).map((vp) => vp.name).join(", ") || "None"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="src">Grover Cleveland and Donald Trump each served two separate terms, so each has two numbers.</p>
        <details className="hnotes">
          <summary>Background notes on each president</summary>
          <dl>
            {presidentRows.map((row) => (
              <div key={row.number}>
                <dt>
                  {row.number}. {row.name}
                </dt>
                <dd>{row.notes ?? "No note in our records."}</dd>
              </div>
            ))}
          </dl>
        </details>
      </section>

      <section className="sec" id="vice-presidents">
        <div className="sec-head">
          <div>
            <h2 id="h-vp" className="sec-t">
              Vice presidents
            </h2>
          </div>
        </div>
        <div className="tscroll" role="region" aria-labelledby="h-vp" tabIndex={0}>
          <table className="tbl hist-t">
            <caption className="sr">Vice presidents of the United States, 1789 to now</caption>
            <thead>
              <tr>
                <th scope="col" className="hist-no">
                  No.
                </th>
                <th scope="col">Vice president</th>
                <th scope="col">Party</th>
                <th scope="col">Term</th>
                <th scope="col">Served under</th>
              </tr>
            </thead>
            <tbody>
              {vpRows.map((row) => (
                <tr key={row.number} id={`vice-president-${row.number}`}>
                  <td className="num hist-no">{row.number}</td>
                  <th scope="row">
                    <span className="hist-n">{row.number}. </span>
                    {row.name}
                  </th>
                  <td data-label="Party">{row.party}</td>
                  <td className="num" data-label="Term">
                    {termLabel(row)}
                    <span className="hist-sub">
                      {dayLabel(row.start)} to {row.end ? dayLabel(row.end) : "now"}
                    </span>
                  </td>
                  <td data-label="Served under">{row.servedUnder.join(", ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="src">Years with no vice president, after a death or a resignation, are left blank. We do not fill them in.</p>
        <details className="hnotes">
          <summary>Background notes on each vice president</summary>
          <dl>
            {vpRows.map((row) => (
              <div key={row.number}>
                <dt>
                  {row.number}. {row.name}
                </dt>
                <dd>{row.notes ?? "No note in our records."}</dd>
              </div>
            ))}
          </dl>
        </details>
      </section>

      <section className="sec" id="congress">
        <div className="sec-head">
          <div>
            <h2 id="h-con" className="sec-t">
              Congress by Congress
            </h2>
          </div>
        </div>
        <p className="lede sm">
          The party with the most seats in each chamber, newest first. Senate counts are the party balance for the whole Congress. House counts are the initial election results.
        </p>
        <div className="tscroll" role="region" aria-labelledby="h-con" tabIndex={0}>
          <table className="tbl hist-t">
            <caption className="sr">Party control of the Senate and the House of Representatives in each Congress, 1st to 120th</caption>
            <thead>
              <tr>
                <th scope="col">Congress</th>
                <th scope="col">Senate</th>
                <th scope="col">House</th>
                <th scope="col">President at the start</th>
              </tr>
            </thead>
            <tbody>
              {congressRows.map((row) => (
                <CongressTableRow key={row.number} row={row} now={now} />
              ))}
            </tbody>
          </table>
        </div>
        <p className="src">
          Sources:{" "}
          <ExtLink className="xl" href={senate.url as string} icon>
            U.S. Senate, party division
          </ExtLink>
          {", "}
          <ExtLink className="xl" href={house.url as string} icon>
            U.S. House History, party divisions
          </ExtLink>
          {". The 120th Congress counts come from THE VOTE research files and are unofficial until certified."}
        </p>
      </section>
    </div>
  );
}
