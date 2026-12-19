import { StatGrid } from "@/components/page/StatGrid"; import { shortMoney } from "@/lib/core/index"; import { dayLabel } from "@/lib/format"; import { stateConfig } from "@/lib/states";
import { moneyTicker, moneyTotals, type TickerItem } from "@/lib/tv/view"; import { section } from "@/lib/tv/nav"; import { MotionGroup } from "@/components/tv/client/home/ElectionMap";
import { SectionLead } from "@/components/tv/home/HomeHero";
const PARTY_LETTER: Record<string, string> = { rep: "R", dem: "D", ind: "I", lib: "L", kp: "KP", wi: "W", oth: "O" };
function moneyParts(text: string) { const [amount, unit] = text.split(" "); return unit ? (<>{amount} <span>{unit}</span></>) : ( amount ); }
function Tick({ item }: { item: TickerItem }) { return (<li className="inline-flex items-baseline gap-2 whitespace-nowrap"> <b>{item.name}</b> <span className={`font-semibold p-3 ${item.party}`}>
        <span aria-hidden="true">{PARTY_LETTER[item.party]}</span> <span className="sr">{item.party === "rep" ? "Republican" : item.party === "dem" ? "Democrat" : ""}</span> </span>
      <span className="muted">{item.race}</span> <span className="font-semibold">{item.text}</span></li>); }
export function HomeMoney() { const state = stateConfig(); const totals = moneyTotals(); const ticker = moneyTicker(); const through = totals.through ? dayLabel(totals.through) : null; const stats = [
    { label: "Raised", value: totals.raised, note: `${totals.campaigns} campaigns` },
    { label: "Spent", value: totals.spent, note: `${Math.round((totals.spent / Math.max(1, totals.raised)) * 100)}% of what they raised` },
    { label: "Cash on hand", value: totals.cash, note: through ? `as of ${through}` : "latest reports" }, { label: "Outside money", value: totals.outside, note: `for or against ${totals.outsideCandidates} candidates`, },
  ]; return (<section className="py-14 bg-band" id="money" aria-labelledby="h-money"> <div className="wrap"> <MotionGroup label="money ticker" className="tk flex flex-wrap items-center gap-4 mb-8 card">
        <p className="inline-flex items-center gap-2 flex-none p-3 font-semibold">FEC money</p>
        <div className="belt overflow-hidden min-w-0 flex-1" style={{ ["--n" as string]: ticker.length }} tabIndex={0} role="region" aria-label="Campaign money by candidate"> <div className="belt-track flex w-max">
            {[false, true].map((copy) => (<ul key={String(copy)} className="belt-set flex gap-8 pr-8" role="list" aria-hidden={copy || undefined} inert={copy || undefined}>{ticker.map((item) => (<Tick key={item.key} item={item} />))}</ul>))}</div></div>
      </MotionGroup>
        <SectionLead id="h-money" title="Where the money comes from" more={{ href: section("money").href, label: "See every campaign" }}>Who pays for each {state.name} campaign, what outside groups spend, and what is left in the bank.</SectionLead>
        <StatGrid stats={stats.map(stat => ({ label: stat.label, value: moneyParts(shortMoney(stat.value)), hint: stat.note, }))} /> </div></section>); }
