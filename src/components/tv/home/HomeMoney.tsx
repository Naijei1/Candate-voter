import Link from "next/link";
import { shortMoney } from "@/lib/finance/model";
import { dayLabel } from "@/lib/format";
import { stateConfig } from "@/lib/states";
import { donorMix, moneyTicker, moneyTotals, raisedVsSpent, topOutside, type TickerItem } from "@/lib/tv/home";
import { eyebrow, section } from "@/lib/tv/nav";
import { allRaces } from "@/lib/tv/people";
import { MotionGroup } from "../client/home/Motion";
import { ExtLink } from "../ExtLink";
import { SectionLead } from "./SectionLead";

const PARTY_LETTER: Record<string, string> = { rep: "R", dem: "D", ind: "I", lib: "L", kp: "KP", wi: "W", oth: "O" };

/** "$36.3 million" keeps its number large and its unit small, on one line, so every card wraps the same way. */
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
    <li className="tk-i">
      <b>{item.name}</b>
      <span className={`tk-p ${item.party}`}>
        <span aria-hidden="true">{PARTY_LETTER[item.party]}</span>
        <span className="sr">{item.party === "rep" ? "Republican" : item.party === "dem" ? "Democrat" : ""}</span>
      </span>
      <span className="tk-r">{item.race}</span> <span className="tk-v">{item.text}</span>
    </li>
  );
}

/** Section 5: the FEC money strip, the big totals, and where the money came from. */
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
    { label: "Outside money", value: totals.outside, note: `for or against ${totals.outsideCandidates} candidates`, hot: true },
  ];
  return (
    <section className="hs hs-money" id="money" aria-labelledby="h-money">
      <MotionGroup label="money ticker" className="tk">
        <p className="tk-tag">FEC money</p>
        {/* Focusable so keyboard users can stop the ticker and scroll it when motion is reduced. */}
        <div className="belt l tk-belt" style={{ ["--n" as string]: ticker.length }} tabIndex={0} role="region" aria-label="Campaign money by candidate">
          <div className="belt-track">
            {[false, true].map((copy) => (
              <ul key={String(copy)} className="belt-set" role="list" aria-hidden={copy || undefined} inert={copy || undefined}>
                {ticker.map((item) => (
                  <Tick key={item.key} item={item} />
                ))}
              </ul>
            ))}
          </div>
        </div>
      </MotionGroup>
      <div className="wrap">
        <SectionLead id="h-money" eyebrow={eyebrow("money")} title="Follow the money." more={{ href: section("money").href, label: "See every campaign" }}>
          Who pays for each {state.name} campaign, what outside groups spend, and what is left in the bank.
        </SectionLead>

        <dl className="mstats">
          {stats.map((stat) => (
            <div key={stat.label} className={stat.hot ? "hot" : undefined}>
              <dt>{stat.label}</dt>
              <dd className="num">{moneyParts(shortMoney(stat.value))}</dd>
              <dd className="mnote">{stat.note}</dd>
            </div>
          ))}
        </dl>

        <div className="mgrid2">
          <div className="mbox">
            <h3>Raised and spent: {senate?.title ?? "U.S. Senate"}</h3>
            <ul className="rvs" role="list">
              {bars.map((row) => (
                <li key={row.person.id}>
                  <p className="rvs-h">
                    <Link href={`/finance/candidates/${row.person.id}`}>
                      {row.person.name} <span className={`pt ${row.person.party}`}>{row.person.partyTag}</span>
                    </Link>
                    <span className="num">
                      Raised {shortMoney(row.raised)} · Spent {shortMoney(row.spent)}
                    </span>
                  </p>
                  <span className={`rvs-bar ${row.person.party}`} aria-hidden="true">
                    <i className="r" style={{ width: `${((row.raised / top) * 100).toFixed(1)}%` }} />
                    <i className="s" style={{ width: `${((row.spent / top) * 100).toFixed(1)}%` }} />
                  </span>
                </li>
              ))}
            </ul>
            <p className="rvs-k" aria-hidden="true">
              <span>
                <i className="sw r" />
                Raised
              </span>
              <span>
                <i className="sw s" />
                Spent
              </span>
            </p>
            <h3 className="mix-h">Where all the money comes from</h3>
            <span className="mix" aria-hidden="true">
              {mix.map((slice) => (
                <i key={slice.key} className={`mx-${slice.key}`} style={{ width: `${(slice.share * 100).toFixed(1)}%` }} />
              ))}
            </span>
            <ul className="mix-k" role="list">
              {mix.map((slice) => (
                <li key={slice.key}>
                  <i className={`sw mx-${slice.key}`} aria-hidden="true" />
                  {slice.label}: <b className="num">{shortMoney(slice.amount)}</b> ({Math.round(slice.share * 100)}%)
                </li>
              ))}
            </ul>
          </div>

          <div className="mbox">
            <h3>Most outside money</h3>
            <p className="mbox-p">Spending by groups not tied to a campaign, such as super PACs. FEC totals by candidate.</p>
            <ol className="oml">
              {outside.map((row, index) => (
                <li key={row.person.id}>
                  <span className="oml-n" aria-hidden="true">
                    {index + 1}
                  </span>
                  <span className="oml-t">
                    <Link href={`/finance/candidates/${row.person.id}`}>{row.person.name}</Link>
                    <span>
                      {row.race} · <span className={`pt ${row.person.party}`}>{row.person.partyTag}</span>
                    </span>
                  </span>
                  <span className="oml-v num">
                    <span>For {shortMoney(row.support)}</span>
                    <span>Against {shortMoney(row.oppose)}</span>
                  </span>
                </li>
              ))}
            </ol>
          </div>
        </div>
        <p className="src-line">
          Source: Federal Election Commission (FEC) reports{through ? ` through ${through}` : ""}.{" "}
          <ExtLink href={`https://www.fec.gov/data/elections/senate/${state.code}/${state.cycle}/`} icon>
            FEC data
          </ExtLink>
        </p>
      </div>
    </section>
  );
}
