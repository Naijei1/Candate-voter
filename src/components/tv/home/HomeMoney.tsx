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
    <li className="tk-i inline-flex items-baseline gap-[8px] whitespace-nowrap [font:600_16px/1.5_ui-monospace,_'SFMono-Regular',_Menlo,_Consolas,_monospace] [&_b]:[font-family:var(--sans)] [&_b]:font-bold">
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
    <section className="hs [@media(max-width:760px)]:[padding:var(--sec-gap)_0] [&_+_.hs]:[border-top:0] [&:nth-of-type(odd)]:[background:none] hs-money [background:var(--band)] [@media(min-width:900px)]:[&_.sl]:flex [@media(min-width:900px)]:[&_.sl]:grid-cols-[minmax(0,_1fr)_minmax(0,_1fr)] [@media(min-width:900px)]:[&_.sl]:[align-items:end] [@media(min-width:900px)]:[&_.sl]:[column-gap:48px] [@media(min-width:900px)]:[&_.sl-t]:block [@media(min-width:900px)]:[&_.sl-h]:[grid-column:1] [@media(min-width:900px)]:[&_.sl-h]:[grid-row:1_/_span_2] [@media(min-width:900px)]:[&_.sl-h]:max-w-[24ch] [@media(min-width:900px)]:[&_.sl-p]:[grid-column:2] [@media(min-width:900px)]:[&_.sl-p]:[grid-row:1] [@media(min-width:900px)]:[&_.sl-p]:m-0 [@media(min-width:900px)]:[&_.sl-more]:[grid-column:2] [@media(min-width:900px)]:[&_.sl-more]:[grid-row:2] [@media(min-width:900px)]:[&_.sl-more]:[justify-self:start] [&_.mbox]:[background:var(--surface-raised)] [@media(min-width:900px)]:[&_.sl-p]:mt-[12px] [&_.tk]:[margin:0_0_40px] [&_.tk]:rounded-[12px] [&_.tk]:overflow-hidden [&_.sl-h]:max-w-[none] relative pt-[var(--sec-gap,96px)] pb-[96px]" id="money" aria-labelledby="h-money">
      <div className="wrap [@media(max-width:760px)]:[padding-inline:16px] [margin:0_auto] [max-width:calc(var(--content)_+_2_*_var(--gutter))] [padding-inline:var(--gutter)] [&.page-top]:[padding-top:var(--page-top)] [&.page-top_>_h1:first-child]:mt-0 [&.page-top_>_.crumbs_+_h1]:mt-0">
      <MotionGroup label="money ticker" className="tk flex items-center gap-[12px] [padding:10px_16px] mb-[72px] [background:var(--surface)] text-(--text) [border-block:1px_solid_var(--border)] [&_.motion-b]:[order:3] [&_.motion-b]:flex-none [&_.belt-set]:gap-[36px] [&_.belt-set]:pr-[36px] [@media(max-width:760px)]:flex-wrap [@media(max-width:760px)]:mb-[48px] [@media(max-width:760px)]:[&_.motion-b]:[order:1] [@media(max-width:760px)]:[&_.motion-b]:ml-auto">
        <p className="tk-tag inline-flex items-center gap-[8px] flex-none [padding:6px_12px] rounded-[6px] [background:var(--accent)] text-(--on-accent) [font:700_14px/1_var(--sans)] tracking-[0]">FEC money</p>
        <div className="belt overflow-hidden [-webkit-mask-image:linear-gradient(90deg,_transparent,_#000_5%,_#000_95%,_transparent)] [mask-image:linear-gradient(90deg,_transparent,_#000_5%,_#000_95%,_transparent)] [&.r_.belt-track]:[animation-name:belt-r] motion-reduce:[-webkit-mask-image:none] motion-reduce:[mask-image:none] motion-reduce:overflow-x-auto l tk-belt [@media(max-width:760px)]:[order:2] [@media(max-width:760px)]:[flex-basis:100%] [flex:1] min-w-0" style={{ ["--n" as string]: ticker.length }} tabIndex={0} role="region" aria-label="Campaign money by candidate">
          <div className="belt-track motion-reduce:[animation:none]! motion-reduce:[transform:none]! flex w-[max-content] [animation:belt-l_calc(var(--n,_8)_*_7s)_linear_infinite]">
            {[false, true].map((copy) => (
              <ul key={String(copy)} className="belt-set motion-reduce:[&[aria-hidden='true']]:hidden flex gap-[16px] pr-[16px]" role="list" aria-hidden={copy || undefined} inert={copy || undefined}>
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

        <dl className="mstats grid grid-cols-[repeat(4,_minmax(0,_1fr))] gap-[16px] [margin:0_0_24px] [&_>_div]:p-[22px] [&_>_div]:rounded-[12px] [&_>_div]:[background:var(--surface)] [&_>_div]:[border:1px_solid_var(--border)] [&_dt]:[font:700_14px/1_var(--sans)] [&_dt]:tracking-normal [&_dt]:text-(--text-muted) [&_dd]:m-0 [&_dd.num]:[font:700_clamp(28px,_3.4vw,_36px)/1.15_var(--sans)] [&_dd.num]:tracking-[-.02em] [&_dd.num]:text-(--text) [&_dd.num]:mt-[12px] [&_dd.num]:whitespace-nowrap [&_dd.num_.unit]:text-[18px] [&_dd.num_.unit]:font-semibold [&_dd.num_.unit]:tracking-normal [@media(max-width:1100px)]:grid-cols-[1fr_1fr] [@media(max-width:760px)]:gap-[10px] [@media(max-width:760px)]:[&_>_div]:p-[16px] [@media(max-width:380px)]:grid-cols-[1fr]">
          {stats.map((stat) => (
            <div key={stat.label}>
              <dt>{stat.label}</dt>
              <dd className="num tabular-nums">{moneyParts(shortMoney(stat.value))}</dd>
              <dd className="mnote text-[16px] text-(--text-muted) mt-[6px]!">{stat.note}</dd>
            </div>
          ))}
        </dl>

        <div className="mgrid2 grid grid-cols-[1.3fr_1fr] gap-[16px] [@media(max-width:1100px)]:grid-cols-[1fr]">
          <div className={mboxClasses}>
            <h3>Raised and spent: {senate?.title ?? "U.S. Senate"}</h3>
            <ul className="rvs grid gap-[16px]" role="list">
              {bars.map((row) => (
                <li key={row.person.id}>
                  <p className="rvs-h [&_a]:text-(--text) [&_a]:font-bold [&_a]:no-underline [&_a:hover]:underline [&_.num]:text-(--text-muted) flex flex-wrap justify-between [gap:4px_12px] text-[16px] mb-[8px]">
                    <Link href={`/finance/candidates/${row.person.id}`}>
                      {row.person.name} <span className={`pt [p&]:text-[16px] [p&]:leading-[1.45] [&:has(~_.pmore[open])]:hidden font-semibold [&.rep]:text-(--text) [&.dem]:text-(--text) [&.ind]:text-(--text) [&.oth]:text-(--text) [&.wi]:text-(--text) [&.lib]:text-(--text) [&.kp]:text-(--text) ${row.person.party}`}>{row.person.partyTag}</span>
                    </Link>
                    <span className="num tabular-nums">
                      Raised {shortMoney(row.raised)} · Spent {shortMoney(row.spent)}
                    </span>
                  </p>
                  <span className={`rvs-bar [&_i]:block [&_i]:h-[10px] [&_i]:rounded-[5px] [&_i]:min-w-[4px] [&_.r]:[background:var(--ramp-2)] [&_.r]:[border:0] [&_.s]:[background:repeating-linear-gradient(135deg,_var(--ramp-2)_0_3px,_transparent_3px_6px)] [&_.s]:[box-shadow:inset_0_0_0_1px_var(--ramp-2)] [&_.s]:[border:0] grid gap-[4px] ${row.person.party}`} aria-hidden="true">
                    <i className="r" style={{ width: `${((row.raised / top) * 100).toFixed(1)}%` }} />
                    <i className="s" style={{ width: `${((row.spent / top) * 100).toFixed(1)}%` }} />
                  </span>
                </li>
              ))}
            </ul>
            <p className="rvs-k [&_span]:inline-flex [&_span]:items-center [&_span]:gap-[6px] flex gap-[18px] mt-[12px] text-[14px] text-(--text-muted)" aria-hidden="true">
              <span>
                <i className="sw inline-block w-[16px] h-[16px] [background:var(--map-0)] [border:1px_solid_var(--map-2)] [&.in]:[background:var(--map-1)] [&.on]:[background:#fff] [&.on]:[border-color:#fff] [&.live]:[background:var(--map-on)] [&.live]:[border-color:var(--map-on)] rounded-[6px] [&.rep]:[background:var(--map-1)] [&.rep]:[border-color:var(--border-strong)] [&.dem]:[background:var(--map-hover)] [&.dem]:[border-color:var(--border-strong)] [&.none]:[background:var(--map-0)] [&.none]:[border-color:var(--border-strong)] [&.r]:[background:var(--ramp-2)] [&.r]:[border:0] [&.s]:[background:repeating-linear-gradient(135deg,_var(--ramp-2)_0_3px,_transparent_3px_6px)] [&.s]:[box-shadow:inset_0_0_0_1px_var(--ramp-2)] [&.s]:[border:0] r" />
                Raised
              </span>
              <span>
                <i className="sw inline-block w-[16px] h-[16px] [background:var(--map-0)] [border:1px_solid_var(--map-2)] [&.in]:[background:var(--map-1)] [&.on]:[background:#fff] [&.on]:[border-color:#fff] [&.live]:[background:var(--map-on)] [&.live]:[border-color:var(--map-on)] rounded-[6px] [&.rep]:[background:var(--map-1)] [&.rep]:[border-color:var(--border-strong)] [&.dem]:[background:var(--map-hover)] [&.dem]:[border-color:var(--border-strong)] [&.none]:[background:var(--map-0)] [&.none]:[border-color:var(--border-strong)] [&.r]:[background:var(--ramp-2)] [&.r]:[border:0] [&.s]:[background:repeating-linear-gradient(135deg,_var(--ramp-2)_0_3px,_transparent_3px_6px)] [&.s]:[box-shadow:inset_0_0_0_1px_var(--ramp-2)] [&.s]:[border:0] s" />
                Spent
              </span>
            </p>
            <h3 className="mt-[28px]">Where all the money comes from</h3>
            <span className="mix flex h-[16px] rounded-[12px] overflow-hidden [background:var(--surface-2)] [&_i]:block [&_i]:h-full" aria-hidden="true">
              {mix.map((slice) => (
                <i key={slice.key} className={`mx-${slice.key}`} style={{ width: `${(slice.share * 100).toFixed(1)}%` }} />
              ))}
            </span>
            <ul className="mix-k [&_li]:relative [&_li]:pl-[22px] [&_li]:leading-[1.45] [&_b]:text-(--text) [&_b]:whitespace-nowrap [&_.sw]:absolute [&_.sw]:left-0 [&_.sw]:top-[4px] [&_.sw]:[border:0] [@media(max-width:760px)]:grid-cols-[1fr] grid [grid-template-columns:1fr_1fr] [gap:6px_16px] mt-[12px] text-[14px] text-(--text-muted)" role="list">
              {mix.map((slice) => (
                <li key={slice.key}>
                  <i className={`sw inline-block w-[16px] h-[16px] [background:var(--map-0)] [border:1px_solid_var(--map-2)] [&.in]:[background:var(--map-1)] [&.on]:[background:#fff] [&.on]:[border-color:#fff] [&.live]:[background:var(--map-on)] [&.live]:[border-color:var(--map-on)] rounded-[6px] [&.rep]:[background:var(--map-1)] [&.rep]:[border-color:var(--border-strong)] [&.dem]:[background:var(--map-hover)] [&.dem]:[border-color:var(--border-strong)] [&.none]:[background:var(--map-0)] [&.none]:[border-color:var(--border-strong)] [&.r]:[background:var(--ramp-2)] [&.r]:[border:0] [&.s]:[background:repeating-linear-gradient(135deg,_var(--ramp-2)_0_3px,_transparent_3px_6px)] [&.s]:[box-shadow:inset_0_0_0_1px_var(--ramp-2)] [&.s]:[border:0] mx-${slice.key}`} aria-hidden="true" />
                  {slice.label}: <b className="num tabular-nums">{shortMoney(slice.amount)}</b> ({Math.round(slice.share * 100)}%)
                </li>
              ))}
            </ul>
          </div>

          <div className={mboxClasses}>
            <h3>Most outside money</h3>
            <p className="text-(--text-muted) text-[16px] [margin:-6px_0_14px]">Spending by groups not tied to a campaign, such as super PACs. FEC totals by candidate.</p>
            <ol className="oml grid gap-[4px] [&_li]:grid [&_li]:grid-cols-[28px_1fr_auto] [&_li]:gap-[12px] [&_li]:items-center [&_li]:[padding:12px_0] [&_li]:[border-top:1px_solid_var(--border)] [&_li:first-child]:[border-top:0]">
              {outside.map((row, index) => (
                <li key={row.person.id}>
                  <span className="[font:700_16px/1_var(--sans)] text-(--text-subtle)" aria-hidden="true">
                    {index + 1}
                  </span>
                  <span className="oml-t [&_a]:text-(--text) [&_a]:font-bold [&_a]:text-[16px] [&_a]:no-underline [&_a:hover]:underline flex flex-col text-[14px] text-(--text-muted)">
                    <Link href={`/finance/candidates/${row.person.id}`}>{row.person.name}</Link>
                    <span>
                      {row.race} · <span className={`pt [p&]:text-[16px] [p&]:leading-[1.45] [&:has(~_.pmore[open])]:hidden font-semibold [&.rep]:text-(--text) [&.dem]:text-(--text) [&.ind]:text-(--text) [&.oth]:text-(--text) [&.wi]:text-(--text) [&.lib]:text-(--text) [&.kp]:text-(--text) ${row.person.party}`}>{row.person.partyTag}</span>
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
        <p className="src-line [&_a]:text-(--text-muted) text-[16px] text-(--text-muted) mt-[20px]">
          Source: Federal Election Commission (FEC) reports{through ? ` through ${through}` : ""}.{" "}
          <ExtLink href={`https://www.fec.gov/data/elections/senate/${state.code}/${state.cycle}/`} icon>
            FEC data
          </ExtLink>
        </p>
      </div>
    </section>
  );
}

const mboxClasses = [
  "mbox p-[24px] rounded-[12px] [background:var(--surface)] [border:1px_solid_var(--border)]",
  "[&_h3]:[font:700_18px/1.3_var(--sans)] [&_h3]:text-(--text) [&_h3]:mb-[14px]",
].join(" ");
