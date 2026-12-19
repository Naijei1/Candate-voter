import Link from "next/link";
import { Crumbs } from "@/components/ui/Guide";
import { ExtLink } from "@/components/tv/ExtLink";
import { dayLabel } from "@/lib/format";
import { basisLabel, chamberControlLabel, congresses, congressStatus, congressYears, HISTORY_SOURCES, historyPartyKey, ordinal, presidents, seatsLine, termLabel, vicePresidents, vicePresidentsOf, type Chamber, type CongressRow } from "@/lib/history/us-history";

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

export default function HistoryPage() {
  const presidentRows = presidents();
  const vpRows = vicePresidents();
  const congressRows = [...congresses()].reverse();
  const now = new Date();
  const senate = HISTORY_SOURCES.senate;
  const house = HISTORY_SOURCES.house;
  return (
    <div className="wrap [@media(max-width:760px)]:[padding-inline:16px] [margin:0_auto] [max-width:calc(var(--content)_+_2_*_var(--gutter))] [padding-inline:var(--gutter)] [&.page-top]:[padding-top:var(--page-top)] [&.page-top_>_h1:first-child]:mt-0 [&.page-top_>_.crumbs_+_h1]:mt-0">
      <Crumbs items={[{ href: "/", label: "Home" }, { label: "History" }]} />
      <h1 className="t-h1 [&.pt]:mt-[8px] [@media(max-width:760px)]:text-[36px] [@media(max-width:760px)]:[body:has(.chead)_&.pt]:text-[28px] [@media(max-width:760px)]:[body:has(.chead)_&.pt]:pt-[12px] [text-wrap:balance] text-(--text) [font:700_var(--fs-5)/1.15_var(--serif)] tracking-[-.02em] pt [p&]:text-[16px] [p&]:leading-[1.45] [&:has(~_.pmore[open])]:hidden font-semibold [&.rep]:text-(--text) [&.dem]:text-(--text) [&.ind]:text-(--text) [&.oth]:text-(--text) [&.wi]:text-(--text) [&.lib]:text-(--text) [&.kp]:text-(--text)">History: presidents and Congress</h1>
      <p className="lede text-[18px] text-(--text-muted) mt-[12px] max-w-[62ch] [@media(max-width:760px)]:text-[18px] [@media(max-width:760px)]:[body:has(.chead)_&]:text-[16px] [@media(max-width:760px)]:[body:has(.chead)_&]:[margin-block:4px_8px] [@media(min-width:761px)]:text-[18px] [&.sm]:text-[16px] [&.sm]:mt-0 [&.sm]:mb-[16px]">
        Every president and vice president since 1789, and which party held the Senate and the House in each Congress. Ask the <Link href="/ask">AI Tool</Link> about any of them.
      </p>
      <nav className="jump flex [gap:4px_8px] flex-wrap mt-[40px] [padding:8px_0] [border-top:1px_solid_var(--line)] [border-bottom:1px_solid_var(--line)] [&_a]:min-h-[44px] [&_a]:inline-flex [&_a]:items-center [&_a]:[padding:0_12px] [&_a]:font-semibold [&_a]:text-[16px] [&_a]:text-(--ink) [&_a]:no-underline [&_a]:rounded-[12px] [&_a:hover]:[background:var(--band)] [@media(max-width:760px)]:[flex-wrap:nowrap] [@media(max-width:760px)]:overflow-x-auto [@media(max-width:760px)]:[scrollbar-width:none] [@media(max-width:760px)]:[margin-inline:-16px] [@media(max-width:760px)]:[padding-inline:16px] [@media(max-width:760px)]:[&_a]:flex-none [@media(max-width:760px)]:[body:has(.chead)_&]:[padding-block:0] [@media(max-width:760px)]:[body:has(.chead)_&_a]:[padding:8px_10px] [@media(max-width:760px)]:[body:has(.chead)_&_a]:min-h-[44px] [@media(max-width:760px)]:[scroll-snap-type:x_proximity] [@media(max-width:760px)]:[scroll-padding-inline:16px] [@media(max-width:760px)]:[-webkit-mask-image:linear-gradient(90deg,_#000_calc(100%_-_40px),_transparent)] [@media(max-width:760px)]:[mask-image:linear-gradient(90deg,_#000_calc(100%_-_40px),_transparent)] [@media(max-width:760px)]:[&_>_*]:[scroll-snap-align:start] [@media(max-width:760px)]:pr-[40px] rounded-[12px] [@media(max-width:760px)]:[body:has(.phead)_&]:[margin-inline:0] [&_.jump-l]:[flex:0_0_100%] [&_.jump-l]:text-[14px] [&_.jump-l]:font-bold [&_.jump-l]:text-(--ink-2) [&_.jump-l]:[padding:4px_12px_0] [&_.jump-l]:tracking-[.02em] [@media(max-width:700px)]:flex-wrap [@media(max-width:700px)]:[overflow-x:visible] [@media(max-width:700px)]:pr-[16px] [@media(max-width:700px)]:[-webkit-mask-image:none] [@media(max-width:700px)]:[mask-image:none] [@media(max-width:700px)]:[&_a]:[flex:0_1_auto] [:root_&.pjump]:sticky [:root_&.pjump]:[top:var(--hh)] [:root_&.pjump]:z-[6] [:root_&.pjump]:mt-[24px] [:root_&.pjump]:[padding:0_8px] [:root_&.pjump]:[gap:0_4px] [:root_&.pjump]:[flex-wrap:nowrap] [:root_&.pjump]:items-center [:root_&.pjump]:overflow-x-auto [:root_&.pjump]:[scrollbar-width:none] [:root_&.pjump]:[background:var(--surface)] [:root_&.pjump]:[border:0] [:root_&.pjump]:[border-bottom:1px_solid_var(--line)] [:root_&.pjump]:rounded-none [:root_&.pjump]:[box-shadow:0_6px_12px_-10px_rgb(40_46_53_/_30%)] [:root_&.pjump_.jump-l]:flex-none [:root_&.pjump_.jump-l]:[padding:0_8px_0_4px] [:root_&.pjump_a]:flex-none [:root_&.pjump_a]:min-h-[44px] [@media(max-width:760px)]:[:root_&.pjump]:[margin-inline:-16px] [@media(max-width:760px)]:[:root_&.pjump]:[padding-inline:8px_40px] [@media(max-width:760px)]:[:root_&.pjump]:[-webkit-mask-image:linear-gradient(90deg,_#000_calc(100%_-_40px),_transparent)] [@media(max-width:760px)]:[:root_&.pjump]:[mask-image:linear-gradient(90deg,_#000_calc(100%_-_40px),_transparent)] [@media(max-width:760px)]:[:root_&.pjump_.jump-l]:absolute [@media(max-width:760px)]:[:root_&.pjump_.jump-l]:w-[1px] [@media(max-width:760px)]:[:root_&.pjump_.jump-l]:h-[1px] [@media(max-width:760px)]:[:root_&.pjump_.jump-l]:overflow-hidden [@media(max-width:760px)]:[:root_&.pjump_.jump-l]:[clip:rect(0_0_0_0)]" aria-label="On this page">
        <a href="#presidents">Presidents</a>
        <a href="#vice-presidents">Vice presidents</a>
        <a href="#congress">Congress by Congress</a>
      </nav>

      <section className={sectionClasses} id="presidents">
        <div className="sec-head flex [align-items:flex-end] justify-between gap-[16px] mb-[24px]">
          <div>
            <h2 id="h-pres" className={sectionTitleClasses}>
              Presidents
            </h2>
          </div>
        </div>
        <div className={tableScrollClasses} role="region" aria-labelledby="h-pres" tabIndex={0}>
          <table className={tableClasses}>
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
                  <td className="num tabular-nums hist-no">{row.number}</td>
                  <th scope="row">
                    <span className="hist-n [@media(max-width:760px)]:[display:inline] hidden">{row.number}. </span>
                    {row.name}
                  </th>
                  <td data-label="Party">{row.party}</td>
                  <td className="num tabular-nums" data-label="Term">
                    {termLabel(row)}
                    <span className="hist-sub block mt-[4px] text-[14px] font-normal leading-[1.35] text-(--ink-2)">
                      {dayLabel(row.start)} to {row.end ? dayLabel(row.end) : "now"}
                    </span>
                  </td>
                  <td data-label="Vice president">{vicePresidentsOf(row).map((vp) => vp.name).join(", ") || "None"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="src text-[16px] text-(--ink-2) mt-[16px] [&_a]:text-(--ink-2) [&_.ck]:text-(--ink) [&_.ck]:font-semibold [@media(max-width:760px)]:text-[16px] max-w-[none]">Grover Cleveland and Donald Trump each served two separate terms, so each has two numbers.</p>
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
      </section>

      <section className={sectionClasses} id="vice-presidents">
        <div className="sec-head flex [align-items:flex-end] justify-between gap-[16px] mb-[24px]">
          <div>
            <h2 id="h-vp" className={sectionTitleClasses}>
              Vice presidents
            </h2>
          </div>
        </div>
        <div className={tableScrollClasses} role="region" aria-labelledby="h-vp" tabIndex={0}>
          <table className={tableClasses}>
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
                  <td className="num tabular-nums hist-no">{row.number}</td>
                  <th scope="row">
                    <span className="hist-n [@media(max-width:760px)]:[display:inline] hidden">{row.number}. </span>
                    {row.name}
                  </th>
                  <td data-label="Party">{row.party}</td>
                  <td className="num tabular-nums" data-label="Term">
                    {termLabel(row)}
                    <span className="hist-sub block mt-[4px] text-[14px] font-normal leading-[1.35] text-(--ink-2)">
                      {dayLabel(row.start)} to {row.end ? dayLabel(row.end) : "now"}
                    </span>
                  </td>
                  <td data-label="Served under">{row.servedUnder.join(", ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="src text-[16px] text-(--ink-2) mt-[16px] [&_a]:text-(--ink-2) [&_.ck]:text-(--ink) [&_.ck]:font-semibold [@media(max-width:760px)]:text-[16px] max-w-[none]">Years with no vice president, after a death or a resignation, are left blank. We do not fill them in.</p>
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
      </section>

      <section className={sectionClasses} id="congress">
        <div className="sec-head flex [align-items:flex-end] justify-between gap-[16px] mb-[24px]">
          <div>
            <h2 id="h-con" className={sectionTitleClasses}>
              Congress by Congress
            </h2>
          </div>
        </div>
        <p className="lede text-[18px] text-(--text-muted) mt-[12px] max-w-[62ch] [@media(max-width:760px)]:text-[18px] [@media(max-width:760px)]:[body:has(.chead)_&]:text-[16px] [@media(max-width:760px)]:[body:has(.chead)_&]:[margin-block:4px_8px] [@media(min-width:761px)]:text-[18px] [&.sm]:text-[16px] [&.sm]:mt-0 [&.sm]:mb-[16px] sm">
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
        <p className="src text-[16px] text-(--ink-2) mt-[16px] [&_a]:text-(--ink-2) [&_.ck]:text-(--ink) [&_.ck]:font-semibold [@media(max-width:760px)]:text-[16px] max-w-[none]">
          Sources:{" "}
          <ExtLink className="xl [&_.ic.xs]:w-[14px] [&_.ic.xs]:h-[14px] [&_.ic.xs]:ml-[4px] [&_.ic.xs]:[vertical-align:-2px] [&_.ic.xs]:flex-none" href={senate.url as string} icon>
            U.S. Senate, party division
          </ExtLink>
          {", "}
          <ExtLink className="xl [&_.ic.xs]:w-[14px] [&_.ic.xs]:h-[14px] [&_.ic.xs]:ml-[4px] [&_.ic.xs]:[vertical-align:-2px] [&_.ic.xs]:flex-none" href={house.url as string} icon>
            U.S. House History, party divisions
          </ExtLink>
          {". The 120th Congress counts come from THE VOTE research files and are unofficial until certified."}
        </p>
      </section>
    </div>
  );
}

const sectionClasses = [
  "sec [@media(max-width:760px)]:mt-[48px] [margin-top:var(--sec-gap)] [&_.sec-head_+_.sec]:mt-[32px]",
  "[&_.sec_+_.sec]:mt-[56px] [@media(max-width:760px)]:[&_.sec-head_+_.sec]:mt-[24px]",
  "[@media(max-width:760px)]:[&_.sec_+_.sec]:mt-[40px] [@media(max-width:760px)]:[body:has(.phead)_&]:mt-[24px]",
].join(" ");

const sectionTitleClasses = [
  "sec-t [body:has(.crumbs,_.page-root)_&:not(.sm)]:[border-left:0] [body:has(.crumbs,_.page-root)_&:not(.sm)]:pl-0",
  "[body:has(.crumbs,_.page-root)_&]:[border-left-color:var(--red-600)]",
  "[body:has(.crumbs,_.page-root)_&]:[border-left:0] [body:has(.crumbs,_.page-root)_&]:pl-0",
  "[font:700_var(--fs-3)/1.2_var(--serif)] tracking-[-.01em]",
].join(" ");

const tableScrollClasses = [
  "tscroll overflow-x-auto",
  "[@media(max-width:760px)]:[&:not(.at-end)]:[-webkit-mask-image:linear-gradient(90deg,_#000_calc(100%_-_48px),_transparent)]",
  "[@media(max-width:760px)]:[&:not(.at-end)]:[mask-image:linear-gradient(90deg,_#000_calc(100%_-_48px),_transparent)]",
].join(" ");

const tableClasses = [
  "tbl w-full [border-collapse:collapse] text-[16px] [&_th]:text-left [&_th]:[padding:12px_12px_12px_0]",
  "[&_th]:[border-bottom:1px_solid_var(--line)] [&_th]:[vertical-align:top] [&_td]:text-left",
  "[&_td]:[padding:12px_12px_12px_0] [&_td]:[border-bottom:1px_solid_var(--line)] [&_td]:[vertical-align:top]",
  "[&_thead_th]:text-[16px] [&_thead_th]:text-(--ink-2) [&_thead_th]:font-bold",
  "[&_thead_th]:[border-bottom:2px_solid_var(--line-2)] [&_tbody_th]:font-semibold [&_.r]:text-right [&_.r]:pr-0",
  "[&_.r]:pl-[16px] [&_.r_+_:is(th,_td)]:pl-[24px] [&_thead_th.r]:whitespace-nowrap [&_td.r]:tabular-nums",
  "[&_td.r]:whitespace-nowrap [&_.ptag]:mr-[6px] [@media(max-width:760px)]:text-[16px] [&_.ui-btn--sm]:min-h-[44px]",
  "[&_.ui-btn--sm]:whitespace-nowrap [@media(max-width:600px)]:[&_.ui-btn--sm]:[padding:0_10px]",
  "[@media(max-width:600px)]:[&_.ui-btn--sm]:text-[16px] hist-t [&_td]:min-w-0 [&_th]:min-w-0 [&_td_.ptag]:mr-0",
  "[@media(max-width:760px)]:[&_thead]:absolute [@media(max-width:760px)]:[&_thead]:w-[1px]",
  "[@media(max-width:760px)]:[&_thead]:h-[1px] [@media(max-width:760px)]:[&_thead]:overflow-hidden",
  "[@media(max-width:760px)]:[&_thead]:[clip:rect(0_0_0_0)] [@media(max-width:760px)]:block",
  "[@media(max-width:760px)]:[&_tbody]:block [@media(max-width:760px)]:[&_tr]:block",
  "[@media(max-width:760px)]:[&_tr]:[padding:12px_0]",
  "[@media(max-width:760px)]:[&_tr]:[border-bottom:1px_solid_var(--line)] [@media(max-width:760px)]:[&_th]:block",
  "[@media(max-width:760px)]:[&_th]:[border:0] [@media(max-width:760px)]:[&_th]:[padding:4px_0]",
  "[@media(max-width:760px)]:[&_td]:block [@media(max-width:760px)]:[&_td]:[border:0]",
  "[@media(max-width:760px)]:[&_td]:[padding:4px_0]",
  "[@media(max-width:760px)]:[&_th]:[font:700_22px/1.2_var(--serif)]",
  "[@media(max-width:760px)]:[&_th_.hist-sub]:[font-family:var(--sans)] [@media(max-width:760px)]:[&_.hide-m]:hidden",
  "[@media(max-width:760px)]:[&_.hist-no]:hidden",
].join(" ");

const hnotesClasses = [
  "hnotes mt-[24px] [border:1px_solid_var(--line)] [border-radius:var(--r)] [background:var(--surface)]",
  "[&_summary]:min-h-[44px] [&_summary]:flex [&_summary]:items-center [&_summary]:[padding:0_16px]",
  "[&_summary]:font-semibold [&_summary]:cursor-pointer [&_dl]:grid [&_dl]:gap-[12px] [&_dl]:[padding:8px_16px_16px]",
  "[&_dt]:font-semibold [&_dd]:m-0 [&_dd]:text-(--ink-2)",
].join(" ");
