import { SectionLead } from "@/components/blocks";
import { StatGrid } from "@/components/layout";
import { dayLabel, section } from "@/lib/model";
import { type TickerItem } from "@/lib/view";
import { nationalMoney, nationalMoneyLabel, nationalTicker } from "@/lib/nationalFinance";
import { MotionGroup } from "@/components/tv/client/home/ElectionMap";
import { SourceText } from "@/components/tv/SourceText";
const PARTY_LETTER: Record<string, string> = { rep: "R", dem: "D", ind: "I", lib: "L", kp: "KP", wi: "W", oth: "O" };
function moneyParts(text: string) { const [amount, unit] = text.split(" "); return unit ? (<>{amount} <span>{unit}</span></>) : ( amount ); }
function Tick({ item }: { item: TickerItem }) { return (<li className="inline-flex items-baseline gap-2 whitespace-nowrap"> <b>{item.name}</b> <span className={`font-semibold px-1 ${item.party}`}>
        <span aria-hidden="true">{PARTY_LETTER[item.party]}</span> <span className="sr">{item.party === "rep" ? "Republican" : item.party === "dem" ? "Democrat" : ""}</span> </span>
      <span className="muted">{item.race}</span> <span className="font-semibold">{item.text}</span></li>); }
export function HomeMoney() { const totals = nationalMoney(); const ticker = nationalTicker(); const through = totals.through ? dayLabel(totals.through) : null; const stats = [
    { label: "Raised", value: totals.raised, note: `${totals.campaigns} campaigns` },
    { label: "Spent", value: totals.spent, note: `${Math.round((totals.spent / Math.max(1, totals.raised)) * 100)}% of what they raised` },
    { label: "Cash on hand", value: totals.cash, note: through ? `as of ${through}` : "latest reports" }, { label: "Campaigns reporting", value: totals.campaigns, note: through ? `through ${through}` : "latest reports" },
  ]; return (<section className="home-sec" id="money" aria-labelledby="h-money"> <div className="wrap"> <MotionGroup className="tk flex flex-wrap items-center gap-4 mb-8 card">
        <p className="inline-flex items-center gap-2 flex-none p-3 font-semibold">FEC campaign money</p>
        <div className="belt overflow-hidden min-w-0 flex-1" style={{ ["--n" as string]: ticker.length }} tabIndex={0} role="region" aria-label="Campaign money by candidate"> <div className="belt-track flex w-max">
            {[false, true].map((copy) => (<ul key={String(copy)} className="belt-set flex gap-8 pr-8" role="list" aria-hidden={copy || undefined} inert={copy || undefined}>{ticker.map((item) => (<Tick key={item.key} item={item} />))}</ul>))}</div></div>
      </MotionGroup>
        <SectionLead id="h-money" title="Where the money comes from" more={{ href: section("money").href, label: "See every campaign" }}>What 2026 U.S. Senate and House campaigns reported to the Federal Election Commission.</SectionLead>
        <StatGrid stats={stats.map(stat => ({ label: stat.label, value: stat.label === "Campaigns reporting" ? stat.value.toLocaleString("en-US") : moneyParts(nationalMoneyLabel(stat.value)), hint: stat.note, }))} />
        <p className="src muted mt-4">Source: <SourceText href={totals.sourceUrl}>Federal Election Commission</SourceText>{through ? `, through ${through}` : ""}.</p> </div></section>); }
