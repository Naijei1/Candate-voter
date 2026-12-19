import { TextLink } from "@/components/ui/TextLink";
import { DataTable } from "@/components/page/DataTable";
import { Section } from "@/components/page/Section";
import { PageShell } from "@/components/page/PageShell";
import { SourceFooter } from "@/components/page/SourceFooter";
import { ExtLink } from "@/components/tv/ExtLink";
import { dayLabel } from "@/lib/format";
import { basisLabel, chamberControlLabel, congresses, congressStatus, congressYears, HISTORY_SOURCES, historyPartyKey, ordinal, presidents, seatsLine, termLabel, vicePresidents, vicePresidentsOf, type Chamber, type President, type CongressRow } from "@/lib/history/us-history";

function Tag({ label }: { label: string }) {
  return <span className={`ptag sm ${historyPartyKey(label)}`}>{label}</span>;
}

function ChamberCell({ chamber, incoming }: { chamber: Chamber; incoming?: boolean }) {
  const basis = basisLabel(chamber);
  return (
    <>
      {chamber.control ? <Tag label={chamber.control} /> : <span className="hist-sub block mt-[4px] text-[14px] font-normal leading-[1.35] text-(--ink-2)">{chamberControlLabel(chamber)}</span>}
      <span className="hist-sub block mt-[4px] text-[14px] font-normal leading-[1.35] text-(--ink-2)">{seatsLine(chamber)}</span>
      {basis ? <span className="hist-sub block mt-[4px] text-[14px] font-normal leading-[1.35] text-(--ink-2)">{basis}</span> : null}
      {chamber.controlNote && !incoming ? <span className="hist-sub block mt-[4px] text-[14px] font-normal leading-[1.35] text-(--ink-2)">{chamber.controlNote}</span> : null}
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
        <span className="hist-sub block mt-[4px] text-[14px] font-normal leading-[1.35] text-(--ink-2)">
          {congressYears(row)}
          {status === "current" ? " (now)" : ""}
        </span>
        {incoming ? <span className="hist-sub block mt-[4px] text-[14px] font-normal leading-[1.35] text-(--ink-2)">Starts {dayLabel(row.start)}.{row.unofficial ? " Race calls as of Dec. 3, 2026, unofficial until certified." : ""}</span> : null}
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

function Terms<T extends President>({ rows, office, related, names }: {
  rows: readonly T[];
  office: "President" | "Vice president";
  related: string;
  names: (row: T) => string;
}) {
  const president = office === "President";
  return (
    <DataTable
      rows={rows}
      className={tableClasses}
      caption={`${president ? "Presidents" : "Vice presidents"} of the United States, 1789 to now`}
      keyOf={row => row.number}
      rowId={row => `${president ? "president" : "vice-president"}-${row.number}`}
      cols={[
        {
          label: "No.",
          hideLabel: true,
          headerClassName: "hist-no",
          className: "num tabular-nums hist-no",
          render: row => row.number,
        },
        {
          label: office,
          rowHeader: true,
          render: row => (
            <>
              <span className="hist-n hidden">{row.number}. </span>
              {row.name}
            </>
          ),
        },
        { label: "Party", render: row => row.party },
        {
          label: "Term",
          className: "num tabular-nums",
          render: row => (
            <>
              {termLabel(row)}
              <span className="hist-sub block mt-[4px] text-[14px] font-normal leading-[1.35] text-(--ink-2)">
                {dayLabel(row.start)} to {row.end ? dayLabel(row.end) : "now"}
              </span>
            </>
          ),
        },
        { label: related, render: names },
      ]}
    />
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
    <PageShell nested
      crumbs={[{ href: "/", label: "Home" }, { label: "History" }]}
      title="History: presidents and Congress"
    >
      <p className="lede text-[18px] text-(--text-muted) mt-[12px] max-w-[62ch]">
        Every president and vice president since 1789, and which party held the Senate and the House in each Congress. Ask the <TextLink href="/ask">AI Tool</TextLink> about any of them.
      </p>
      <nav className="jump flex gap-3 flex-wrap mt-[40px] [padding:8px_0] [border-top:1px_solid_var(--line)] [border-bottom:1px_solid_var(--line)] rounded-card" aria-label="On this page">
        <TextLink href="#presidents">Presidents</TextLink>
        <TextLink href="#vice-presidents">Vice presidents</TextLink>
        <TextLink href="#congress">Congress by Congress</TextLink>
      </nav>

      <Section
        grouped
        id="presidents"
        headingId="h-pres"
        title="Presidents"
      >
        <div className={tableScrollClasses} role="region" aria-labelledby="h-pres" tabIndex={0}>
          <Terms
            rows={presidentRows}
            office="President"
            related="Vice president"
            names={row => vicePresidentsOf(row).map(vp => vp.name).join(", ") || "None"}
          />
        </div>
        <SourceFooter>Grover Cleveland and Donald Trump each served two separate terms, so each has two numbers.</SourceFooter>
        <details className={hnotesClasses}>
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
      </Section>

      <Section
        grouped
        id="vice-presidents"
        headingId="h-vp"
        title="Vice presidents"
      >
        <div className={tableScrollClasses} role="region" aria-labelledby="h-vp" tabIndex={0}>
          <Terms
            rows={vpRows}
            office="Vice president"
            related="Served under"
            names={row => row.servedUnder.join(", ")}
          />
        </div>
        <SourceFooter>Years with no vice president, after a death or a resignation, are left blank. We do not fill them in.</SourceFooter>
        <details className={hnotesClasses}>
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
      </Section>

      <Section
        grouped
        id="congress"
        headingId="h-con"
        title="Congress by Congress"
      >
        <p className="lede text-[18px] text-(--text-muted) mt-[12px] max-w-[62ch] sm">
          The party with the most seats in each chamber, newest first. Senate counts are the party balance for the whole Congress. House counts are the initial election results.
        </p>
        <div className={tableScrollClasses} role="region" aria-labelledby="h-con" tabIndex={0}>
          <table className={tableClasses}>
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
        <SourceFooter>
          Sources:{" "}
          <ExtLink className="xl" href={senate.url as string} icon>
            U.S. Senate, party division
          </ExtLink>
          {", "}
          <ExtLink className="xl" href={house.url as string} icon>
            U.S. House History, party divisions
          </ExtLink>
          {". The 120th Congress counts come from THE VOTE research files and are unofficial until certified."}
        </SourceFooter>
      </Section>
    </PageShell>
  );
}

const tableScrollClasses = "tscroll overflow-x-auto";

const tableClasses = "tbl w-full [border-collapse:collapse] text-[16px] hist-t";

const hnotesClasses = "hnotes mt-[24px] [border:1px_solid_var(--line)] [border-radius:var(--r)] [background:var(--surface)]";
