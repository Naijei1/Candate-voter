import { Button } from "@/components/ui";
import { RESULTS_VISIBLE } from "@/lib/tv/results-gate";
import { stateConfig, isStateCode } from "@/lib/states";
import { HeroFilm, ElectionMap } from "@/components/tv/client/home/ElectionMap";
import { Icon } from "@/components/ui/Icon";
import { electionStatus } from "@/lib/tv/election";
import { ElectionStatus } from "@/components/tv/RaceCard";
import { TextLink, NavigationLink as Link } from "@/components/ui/TextLink";
import { alertExamples, zipRaceIndex, racesToWatch, type HomePerson, type WatchCard, compareRaces, electionMapData } from "@/lib/tv/home";
import { ZipFinder } from "@/components/tv/client/home/Locate";
import { section } from "@/lib/tv/nav";
import { AskChat } from "@/components/chat/AskChat";
import { initials } from "@/lib/tv/party";
import { ComparePreview } from "@/components/tv/client/home/ComparePreview";
import { dayLabel } from "@/lib/format";
import { newsFeed, type FeedItem } from "@/lib/tv/news";
import { ExtLink } from "@/components/tv/ExtLink";
import { stateRows } from "@/components/tv/StateExplorer";
import { UsGeoMap } from "@/components/tv/UsGeoMap";
import { type ReactNode } from "react";

export function HomeHero() {
  const state = stateConfig();
  const over = electionStatus(state).over;
  return (<>
      <section className="hh [@media(max-width:760px)]:[min-height:auto] [@media(max-width:760px)]:[padding-bottom:0px] relative [min-height:min(86vh,_780px)] grid [place-items:center] text-center overflow-hidden [isolation:isolate] [background:#14171A]" id="hero" aria-labelledby="h-hero">
        <HeroFilm targetId="hero" />
        <div className="hh-c [@media(max-width:360px)]:[padding-top:28px] [@media(max-width:760px)]:[padding:48px_16px_96px] [padding:96px_24px_120px] max-w-[980px] [--focus:var(--on-accent)]">
          <p className="hh-stars [@media(max-width:359px)]:[padding-left:1em] [@media(max-width:760px)]:[letter-spacing:1em] [@media(max-width:760px)]:[margin-left:1em] [&_span]:[font-size:18px] tracking-[1.6em] text-[14px] max-w-[none] [margin:0_auto_8px] pl-[1.6em] text-(--link)" aria-hidden="true">★ <span>★</span> ★</p>
          <h1 id="h-hero" className="hh-t [font:700_clamp(64px,_12vw,_168px)/.95_var(--serif)] tracking-[.06em] m-[0] text-(--cream) pl-[.06em] [text-shadow:0_4px_28px_rgb(0_0_0_/_55%)]" translate="no">THE VOTE</h1>
          <span className="hh-rule block h-[4px] [margin:22px_auto_22px] rounded-[2px] w-[96px] [background:linear-gradient(90deg,_var(--accent)_0_50%,_var(--accent)_50%_100%)]" aria-hidden="true" />
          <p className="hh-s text-(--cream) [text-shadow:0_1px_14px_rgb(0_0_0_/_60%)] max-w-[none] [margin-inline:auto] text-[clamp(18px,_2vw,_22px)] leading-[1.45] text-(--text)">
            Explore U.S. Senate and House races and campaign finance in all 50 states.
            <b>Kentucky’s full ballot guide includes {RESULTS_VISIBLE && `${state.cycle} winners, `}officeholders and districts.</b>
          </p>
          {over ? null : (<p className="hh-live [&_.dot]:[background:var(--accent)] inline-flex items-center gap-[8px] mt-[18px] text-[16px] text-(--text) [padding:6px_14px] rounded-ui [background:rgb(20_23_26_/_60%)] [border:1px_solid_rgb(var(--fg-rgb)_/_18%)] [margin-inline:auto] max-w-[none]">
              <span className="dot" aria-hidden="true" />
              Live now: {state.name}’s U.S. Senate and House races.
            </p>)}
          <div className="hh-a [@media(max-width:760px)]:flex-col [@media(max-width:760px)]:[align-items:stretch] [@media(max-width:760px)]:w-full [@media(max-width:760px)]:[margin-top:24px] flex flex-wrap justify-center gap-4 mt-[32px]"><Button href="#start-here" variant="primary" size="lg">Find my races <Icon name="arrow" size="sm" /></Button></div></div>
      </section>
      <section className="hstat m-0 p-0 [background:#22272C] [border-bottom:1px_solid_rgb(var(--fg-rgb)_/_8%)]" aria-label="Election status"><div className="wrap"><ElectionStatus where /></div></section>
    </>);
}

export function HomeAffects({ headingLevel = 2 }: { headingLevel?: 1 | 2 }) {
  const state = stateConfig();
  const examples = alertExamples();
  const Heading = headingLevel === 1 ? "h1" : "h2";
  return (<section className="hs hs-aff relative py-[96px]" id="affects" aria-labelledby="h-affects">
      <div className="wrap aff-g grid grid-cols-[minmax(0,_1fr)_minmax(0,_1fr)] gap-[56px] [align-items:start]">
        <div className="aff-l [&_.sl-h]:[max-width:none]">
          <Heading id="h-affects" className="sl-h max-w-[none] [font:700_clamp(28px,_4.2vw,_48px)/1.08_var(--serif)] tracking-[-.015em] text-(--text) max-w-[24ch]">What affects you</Heading>
          <p className="sl-p text-(--text-muted) text-[18px] mt-3 max-w-[62ch]">Enter your ZIP code to see the races on your ballot, or follow a race to get its filings and results by email.</p>
          <ZipFinder cycle={state.cycle} races={zipRaceIndex(state)} id="aff-zip" />
          <p className="aff-alt [&_a]:[min-height:44px] [&_a]:inline-flex [&_a]:items-center mt-4 text-(--text-muted) flex flex-wrap items-center [gap:4px_12px]"><TextLink href="/ballot">Or pick your county</TextLink></p>
        </div>
        <div className="aff-r">
          <p className="[font:700_14px/1_var(--sans)] tracking-[0] text-(--text-subtle) mb-[14px]">Alerts</p>
          <ul className="alerts grid gap-[14px]" role="list">
            {examples.map((row) => (<li key={row.kind} className="al [padding:16px_18px] rounded-card [background:var(--surface)] [border:1px_solid_var(--border)] [box-shadow:var(--shadow)] text-(--text) [border-color:transparent] live">
                <p className="flex flex-wrap items-center gap-[8px] [font:700_14px/1.2_var(--sans)] tracking-[0]"><Icon name="bell" size="xs" />{row.kind}</p>
                <p className="al-t mt-[8px] text-[16px]"><TextLink href={row.href}>{row.text}</TextLink></p>
                <p className="al-m mt-[6px] text-[14px] text-(--text-muted)">Sample email alert{row.date ? ` · report filed ${row.date}` : ""}</p></li>))}
            <li className="al [padding:16px_18px] rounded-card [background:var(--surface)] [border:1px_solid_var(--border)] [box-shadow:var(--shadow)] text-(--text) [border-color:transparent]">
              <p className="flex flex-wrap items-center gap-[8px] [font:700_14px/1.2_var(--sans)] tracking-[0]"><Icon name="building" size="xs" />New candidate filing · Certified results</p>
              <p className="al-t mt-[8px] text-[16px]">Follow a race or candidate to get these by email.</p>
              <p className="al-m mt-[6px] text-[14px] text-(--text-muted)"><TextLink href="/account">My watchlist</TextLink></p>
            </li>
            <li className="al [padding:16px_18px] rounded-card [background:var(--surface)] [border:1px_solid_var(--border)] [box-shadow:var(--shadow)] text-(--text) [border-color:transparent] soon-al">
              <p className="flex flex-wrap items-center gap-[8px] [font:700_14px/1.2_var(--sans)] tracking-[0]">
                <Icon name="flag" size="xs" />
                Bills and laws
                <span className="al-tag ml-auto [padding:3px_8px] rounded-[4px] text-[14px] tracking-[.08em] soon inline-flex items-center min-h-[24px] [padding:0_10px] mr-[6px] rounded-ui [font:700_14px/1_var(--sans)] tracking-normal text-(--accent-t) [border:1px_solid_rgb(126_154_227_/_55%)] [vertical-align:2px] [border-color:rgb(143_178_255_/_50%)] [background:rgb(60_90_166_/_22%)]">Coming next</span>
              </p>
              <p className="al-t mt-[8px] text-[16px]">When a bill passes in Frankfort or Washington, we will say how it may affect your ZIP code, and say so when it will not. Find My Statutes comes with it.</p>
              <p className="al-m mt-[6px] text-[14px] text-(--text-muted)">No bill alerts have been sent yet.</p></li></ul></div></div></section>);
}

export const SAMPLE_QUESTIONS = [ "How much has each Senate candidate raised?", "Who won the 6th District?", "Where does Zach Dembo stand on health care costs?", "Who ran in the 4th District?", "Who gives to Andy Barr’s campaign?", "What did Comer and Williams say about data centers?", ];

const CARDS = [ { title: "Learn the candidates", text: "From their own websites, statements and FEC filings." }, { title: "See the differences", text: "Side by side, issue by issue, with every source." }, { title: "Find the middle ground", text: "Where two candidates say the same thing." }, ];

export function HomeAsk() {
  const state = stateConfig();
  return (<section className="hs hs-ask [background:var(--band)] relative py-[96px]" id="ask" aria-labelledby="h-ask">
      <div className="wrap">
        <SectionLead id="h-ask" title="Ask about any candidate" more={{ href: section("ask").href, label: "Open the AI Tool" }}>Learn who they are, how they differ, and where they find middle ground.</SectionLead>
        <AskChat compact prompts={SAMPLE_QUESTIONS} cycle={state.cycle} state={state.code} />
        <dl className="ab-list [&_dd]:[margin:6px_0_0] [&_dd]:[color:var(--text-muted)] [&_dd]:[font-size:16px] [&_dd]:[max-width:none] [&_dt]:[font:700_18px/1.3_var(--sans)] [&_dt]:[color:var(--text)] [&_>_div]:[padding-top:16px] grid grid-cols-[repeat(3,_minmax(0,_1fr))] [gap:0_32px] mt-[40px] [border-top:1px_solid_var(--border)]">{CARDS.map((card) => (<div key={card.title}><dt>{card.title}</dt><dd>{card.text}</dd></div>))}</dl></div></section>);
}

function Face({ person }: { person: HomePerson }) {
  return <span className="rw-ph [&_img]:w-full [&_img]:[height:100%] [&_img]:[object-fit:cover] flex-none w-[44px] h-[44px] rounded-[50%] overflow-hidden [background:var(--surface-raised)] grid [place-items:center] [font:700_14px/1_var(--sans)] text-(--text-muted)">{person.photo ? <img src={person.photo} alt="" loading="lazy" width={40} height={40} /> : <span className="ini">{initials(person.name)}</span>}</span>;
}

function Name({ person }: { person: HomePerson }) { return (<span className="rw-n [&_b]:font-semibold [&_b]:[overflow-wrap:anywhere] flex items-center gap-3 min-w-0"><Face person={person} /><span><b>{person.name}</b><span className="text-[14px] text-(--text-muted)">{person.partyTag}{person.won ? " · Won" : ""}</span></span></span>); }

export function WatchCardView({ card }: { card: WatchCard }) {
  const [a, b] = card.pair;
  return (<li className="rw [border-bottom:1px_solid_var(--border)] max-w-[none]">
      <Link className="rw-a [@media(max-width:900px)]:grid-cols-1 [@media(max-width:900px)]:gap-3 [margin-block:0] grid grid-cols-[minmax(0,_3fr)_minmax(0,_5fr)_minmax(0,_5fr)] [gap:16px_32px] items-center [padding:20px_0] text-(--text) no-underline" href={`/races/${card.raceId}`}>
        <span className="rw-t [&_b]:[font:700_20px/1.25_var(--serif)] [&_b]:[color:var(--cream)] grid gap-[4px]"><b>{card.title}</b><span className="text-[14px] text-(--text-muted)">{card.tag}</span></span>
        <span className="rw-pair [@media(max-width:420px)]:grid-cols-1 [@media(max-width:420px)]:[gap:10px] grid grid-cols-[minmax(0,_1fr)_minmax(0,_1fr)] gap-4"><Name person={a} /><Name person={b} /></span>
        <span className="text-(--text-muted) text-[16px]">{card.reason}{card.candidates > 2 ? <span className="rw-more"> {card.candidates} candidates on the ballot.</span> : null}</span></Link></li>);
}

export function HomeRaces() {
  const cards = racesToWatch().slice(0, 3);
  return (<section className="hs hs-races relative py-[96px]" id="races" aria-labelledby="h-races">
      <div className="wrap">
        <SectionLead id="h-races" title="Races to watch" more={{ href: section("races").href, label: "All races" }}>Open seats first, then the races with the most money.</SectionLead>
        <ul className="rws [border-top:1px_solid_var(--border)] mt-[8px]" role="list">{cards.map((card) => (<WatchCardView key={card.raceId} card={card} />))}</ul></div></section>);
}

export function HomeCompare({ lead = true }: { lead?: boolean }) {
  const state = stateConfig();
  const data = compareRaces(state);
  const initial = data.races.find((race) => race.raceId === `${state.cycle}-house-${state.code}-01`)?.raceId ?? data.races[0]?.raceId ?? "";
  if (data.races.length === 0) return null;
  return (<section className="hs hs-cmp [background:var(--band)] relative py-[96px]" id="compare" aria-labelledby="h-compare">
      <div className="wrap">
        {lead ? (<SectionLead id="h-compare" title="Compare two candidates" more={{ href: section("compare").href, label: "Compare any two" }}>What each candidate said on the same five issues, side by side, with the source for every line.</SectionLead>) : (<h2 id="h-compare" className="sr">Compare two candidates</h2>)}
        <ComparePreview issues={data.issues} races={data.races} initial={initial} /></div></section>);
}

function level(item: FeedItem): string { return item.races.length > 0 ? "Federal" : item.kindLabel; }

function Meta({ item }: { item: FeedItem }) { return (<span className="text-[14px] text-(--text-muted)">{item.source} · {dayLabel(item.date)}{item.races.length ? ` · ${item.races.map((race) => race.short).join(", ")}` : ` · ${level(item)}`}</span>); }

export async function HomeNews() {
  const items = await newsFeed();
  const lead = items.find((item) => item.image) ?? items[0];
  const rest = items.filter((item) => item !== lead).slice(0, 6);
  const sources = [...new Set(items.map((item) => item.source))];
  return (<section className="hs hs-news relative py-[96px]" id="news" aria-labelledby="h-news">
      <div className="wrap">
        <SectionLead id="h-news" title="News and candidate statements" more={{ href: section("news").href, label: "Open the News Feed" }}>Statements from their offices and Kentucky reporting on the races. Each headline opens the original.</SectionLead>
        {!lead ? (<p className="missing-record">No stories in our feed right now.</p>) : (<div className="nl [@media(max-width:900px)]:grid-cols-1 [@media(max-width:900px)]:[gap:24px] grid grid-cols-[minmax(0,_5fr)_minmax(0,_7fr)] gap-[40px] [align-items:start]">
            <ExtLink className="nl-lead [&_.nl-t]:[font:700_24px/1.25_var(--serif)] [margin-block:0] grid gap-3 text-(--text) no-underline" href={lead.url}>{lead.image ? <img src={lead.image.url} alt="" loading="lazy" decoding="async" width={640} height={360} /> : null}<span className="nl-t">{lead.title}</span><Meta item={lead} /></ExtLink>
            <ul className="nl-list [&_.nl-t]:[font:600_18px/1.35_var(--sans)] [&_li]:[border-bottom:1px_solid_var(--border)] [&_li]:[max-width:none] [border-top:1px_solid_var(--border)]" role="list">{rest.map((item) => (<li key={item.url}><ExtLink href={item.url}><span className="nl-t">{item.title}</span><Meta item={item} /></ExtLink></li>))}</ul>
          </div>)}
        <p className="src-line text-[16px] text-(--text-muted) mt-[20px]">{sources.length ? `From the public feeds of ${sources.join(" and ")}. ` : null}<TextLink href="/sources">All sources</TextLink></p></div></section>);
}

export function HomeMap() {
  const state = stateConfig();
  const states = stateRows().map((row) => ({ ...row, houseDistricts: isStateCode(row.code) ? stateConfig(row.code).houseDistricts : undefined }));
  return (<section className="hs hs-map relative py-[96px]" id="start-here" aria-labelledby="h-map">
      <div className="wrap" id="map">
        <SectionLead id="h-map" title="Start here">Enter your ZIP code, or pick any state on the map.</SectionLead>
        <ZipFinder cycle={state.cycle} races={zipRaceIndex(state)} />
        <ElectionMap data={electionMapData(state)} states={states} usMap={<UsGeoMap states={states} zoomable idBase="home-map" label="United States map. Select any state to zoom in." />} /></div></section>);
}

export function SectionLead({ id, title, children, more, }: { id: string; title: string; children?: ReactNode; more?: { href: string; label: string }; }) {
  return (<div className="sl [@media(max-width:760px)]:flex-col [@media(max-width:760px)]:[align-items:flex-start] [@media(max-width:760px)]:[margin-bottom:28px] flex justify-between gap-[24px] mb-[40px] items-end [flex-direction:row] text-left">
      <div className="sl-t"><h2 id={id} className="sl-h max-w-[none] [font:700_clamp(28px,_4.2vw,_48px)/1.08_var(--serif)] tracking-[-.015em] text-(--text) max-w-[24ch]">{title}</h2>{children ? <p className="sl-p text-(--text-muted) text-[18px] mt-3 max-w-[62ch]">{children}</p> : null}</div>
      {more ? (<Link className="sl-more inline-flex items-center gap-[6px] min-h-[44px] text-(--link) font-semibold underline [text-underline-offset:4px] flex-none" href={more.href}>{more.label}<Icon name="arrow" size="sm" /></Link>) : null}</div>);
}
