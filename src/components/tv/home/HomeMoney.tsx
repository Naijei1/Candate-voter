import { TextLink } from "@/components/ui/TextLink";
import { StatGrid } from "@/components/page/StatGrid";
import Link from "next/link";
import { shortMoney } from "@/lib/finance/model";
import { dayLabel } from "@/lib/format";
import { stateConfig } from "@/lib/states";
import { donorMix, moneyTicker, moneyTotals, raisedVsSpent, topOutside, type TickerItem } from "@/lib/tv/home";
import { section } from "@/lib/tv/nav";
import { allRaces } from "@/lib/tv/people";
import { MotionGroup } from "../client/home/Motion";
import { ExtLink } from "../ExtLink";
import { SectionLead } from "./SectionLead";

const PARTY_LETTER: Record<string, string> = { rep: "R", dem: "D", ind: "I", lib: "L", kp: "KP", wi: "W", oth: "O" };

function moneyParts(text: string) {
  const [amount, unit] = text.split(" ");
  return unit ? (
    <>
      {amount} <span className="unit">{unit}</span>
    </>
  ) : (
    amount
  );
}

function Tick({ item }: { item: TickerItem }) {
  return (
    <li className="tk-i inline-flex items-baseline gap-[8px] whitespace-nowrap [font:600_16px/1.5_ui-monospace,_'SFMono-Regular',_Menlo,_Consolas,_monospace]">
      <b>{item.name}</b>
      <span className={`[font:700_14px/1_var(--sans)] [padding:3px_5px] rounded-[4px] text-(--chip-text) [background:var(--chip-bg)] [box-shadow:inset_0_0_0_1px_var(--chip-border)] ${item.party}`}>
        <span aria-hidden="true">{PARTY_LETTER[item.party]}</span>
        <span className="sr">{item.party === "rep" ? "Republican" : item.party === "dem" ? "Democrat" : ""}</span>
      </span>
      <span className="text-(--text-muted)">{item.race}</span> <span className="text-(--text) font-semibold">{item.text}</span>
    </li>
  );
}

export function HomeMoney() {
  const state = stateConfig();
  const totals = moneyTotals();
  const mix = donorMix();
  const ticker = moneyTicker();
  const senate = allRaces(state).find((race) => race.office === "senate");
  const bars = senate ? raisedVsSpent(senate) : [];
  const top = Math.max(1, ...bars.flatMap((row) => [row.raised, row.spent]));
  const outside = topOutside(3);
  const through = totals.through ? dayLabel(totals.through) : null;
  const stats = [
    { label: "Raised", value: totals.raised, note: `${totals.campaigns} campaigns` },
    { label: "Spent", value: totals.spent, note: `${Math.round((totals.spent / Math.max(1, totals.raised)) * 100)}% of what they raised` },
    { label: "Cash on hand", value: totals.cash, note: through ? `as of ${through}` : "latest reports" },
    { label: "Outside money", value: totals.outside, note: `for or against ${totals.outsideCandidates} candidates`, },
  ];
  return (
    <section className="hs hs-money [background:var(--band)] relative pt-[var(--sec-gap,96px)] pb-[96px]" id="money" aria-labelledby="h-money">
      <div className="wrap [margin:0_auto] [max-width:calc(var(--content)_+_2_*_var(--gutter))] [padding-inline:var(--gutter)]">
      <MotionGroup label="money ticker" className="tk flex items-center gap-[12px] [padding:10px_16px] mb-[72px] [background:var(--surface)] text-(--text) [border-block:1px_solid_var(--border)]">
        <p className="tk-tag inline-flex items-center gap-[8px] flex-none [padding:6px_12px] rounded-[6px] [background:var(--accent)] text-(--on-accent) [font:700_14px/1_var(--sans)] tracking-[0]">FEC money</p>
        <div className="belt overflow-hidden [-webkit-mask-image:linear-gradient(90deg,_transparent,_#000_5%,_#000_95%,_transparent)] [mask-image:linear-gradient(90deg,_transparent,_#000_5%,_#000_95%,_transparent)] motion-reduce:[-webkit-mask-image:none] motion-reduce:[mask-image:none] motion-reduce:overflow-x-auto l tk-belt [flex:1] min-w-0" style={{ ["--n" as string]: ticker.length }} tabIndex={0} role="region" aria-label="Campaign money by candidate">
          <div className="belt-track motion-reduce:[animation:none]! motion-reduce:[transform:none]! flex w-[max-content] [animation:belt-l_calc(var(--n,_8)_*_7s)_linear_infinite]">
            {[false, true].map((copy) => (
              <ul key={String(copy)} className="belt-set flex gap-[16px] pr-[16px]" role="list" aria-hidden={copy || undefined} inert={copy || undefined}>
                {ticker.map((item) => (
                  <Tick key={item.key} item={item} />
                ))}
              </ul>
            ))}
          </div>
        </div>
      </MotionGroup>
        <SectionLead id="h-money" title="Where the money comes from" more={{ href: section("money").href, label: "See every campaign" }}>
          Who pays for each {state.name} campaign, what outside groups spend, and what is left in the bank.
        </SectionLead>

        <StatGrid stats={stats.map(stat => ({
          label: stat.label,
          value: moneyParts(shortMoney(stat.value)),
          hint: stat.note,
        }))} />

        <div className="mgrid2 grid grid-cols-[1.3fr_1fr] gap-[16px]">
          <div className={mboxClasses}>
            <h3>Raised and spent: {senate?.title ?? "U.S. Senate"}</h3>
            <ul className="rvs grid gap-[16px]" role="list">
              {bars.map((row) => (
                <li key={row.person.id}>
                  <p className="rvs-h flex flex-wrap justify-between [gap:4px_12px] text-[16px] mb-[8px]">
                    <Link href={`/finance/candidates/${row.person.id}`}>
                      {row.person.name} <span className={`pt font-semibold ${row.person.party}`}>{row.person.partyTag}</span>
                    </Link>
                    <span className="num tabular-nums">
                      Raised {shortMoney(row.raised)} · Spent {shortMoney(row.spent)}
                    </span>
                  </p>
                  <span className={`rvs-bar grid gap-[4px] ${row.person.party}`} aria-hidden="true">
                    <i className="r" style={{ width: `${((row.raised / top) * 100).toFixed(1)}%` }} />
                    <i className="s" style={{ width: `${((row.spent / top) * 100).toFixed(1)}%` }} />
                  </span>
                </li>
              ))}
            </ul>
            <p className="rvs-k flex gap-[18px] mt-[12px] text-[14px] text-(--text-muted)" aria-hidden="true">
              <span>
                <i className="sw inline-block w-[16px] h-[16px] [background:var(--map-0)] [border:1px_solid_var(--map-2)] rounded-[6px] r" />
                Raised
              </span>
              <span>
                <i className="sw inline-block w-[16px] h-[16px] [background:var(--map-0)] [border:1px_solid_var(--map-2)] rounded-[6px] s" />
                Spent
              </span>
            </p>
            <h3 className="mt-[28px]">Where all the money comes from</h3>
            <span className="mix flex h-[16px] rounded-card overflow-hidden [background:var(--surface-2)]" aria-hidden="true">
              {mix.map((slice) => (
                <i key={slice.key} className={`mx-${slice.key}`} style={{ width: `${(slice.share * 100).toFixed(1)}%` }} />
              ))}
            </span>
            <ul className="mix-k grid [grid-template-columns:1fr_1fr] [gap:6px_16px] mt-[12px] text-[14px] text-(--text-muted)" role="list">
              {mix.map((slice) => (
                <li key={slice.key}>
                  <i className={`sw inline-block w-[16px] h-[16px] [background:var(--map-0)] [border:1px_solid_var(--map-2)] rounded-[6px] mx-${slice.key}`} aria-hidden="true" />
                  {slice.label}: <b className="num tabular-nums">{shortMoney(slice.amount)}</b> ({Math.round(slice.share * 100)}%)
                </li>
              ))}
            </ul>
          </div>

          <div className={mboxClasses}>
            <h3>Most outside money</h3>
            <p className="text-(--text-muted) text-[16px] [margin:-6px_0_14px]">Spending by groups not tied to a campaign, such as super PACs. FEC totals by candidate.</p>
            <ol className="oml grid gap-[4px]">
              {outside.map((row, index) => (
                <li key={row.person.id}>
                  <span className="[font:700_16px/1_var(--sans)] text-(--text-subtle)" aria-hidden="true">
                    {index + 1}
                  </span>
                  <span className="oml-t flex flex-col text-[14px] text-(--text-muted)">
                    <TextLink href={`/finance/candidates/${row.person.id}`}>{row.person.name}</TextLink>
                    <span>
                      {row.race} · <span className={`pt font-semibold ${row.person.party}`}>{row.person.partyTag}</span>
                    </span>
                  </span>
                  <span className="flex flex-col [align-items:flex-end] text-[14px] font-bold text-(--text) num tabular-nums">
                    <span>For {shortMoney(row.support)}</span>
                    <span>Against {shortMoney(row.oppose)}</span>
                  </span>
                </li>
              ))}
            </ol>
          </div>
        </div>
        <p className="src-line text-[16px] text-(--text-muted) mt-[20px]">
          Source: Federal Election Commission (FEC) reports{through ? ` through ${through}` : ""}.{" "}
          <ExtLink href={`https://www.fec.gov/data/elections/senate/${state.code}/${state.cycle}/`} icon>
            FEC data
          </ExtLink>
        </p>
      </div>
    </section>
  );
}

const mboxClasses = "mbox p-[24px] rounded-card [background:var(--surface)] [border:1px_solid_var(--border)]";
