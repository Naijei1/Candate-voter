import { TextLink, NavigationLink as Link } from "@/components/ui/TextLink";
import { Button, DropdownMenu } from "@/components/ui";
import { AccountMenu } from "../site/AccountMenu";
import { dayLabel } from "@/lib/format";
import { stateConfig, statePath } from "@/lib/states";
import { HOME_NAV, MY_RACES, PRIMARY, MORE, menuLabel, SECTIONS } from "@/lib/tv/nav";
import { siteIndex } from "@/lib/tv/site-index";
import { CommandPalette, SearchButton, NavigationDrawer, PrimaryNav } from "@/components/tv/client/NavigationDrawer";
import { ReportButton, ReportDialog } from "@/components/tv/client/Report";
import { Toast, YoursLink } from "@/components/tv/client/Follow";
import { Icon } from "@/components/ui/Icon";
import { WhereToVote } from "@/components/tv/RaceCard";

const DATA_CHECKED = "2026-11-22";

function Brand() {
  return (<Link className="brand inline-flex items-center gap-[10px] min-h-[44px] flex-none no-underline text-(--text)" href="/" aria-label="THE VOTE, home">
      <span className="brand-mark max-[360px]:size-7 max-[601px]:size-[30px] [box-shadow:0_0_0_2px_#fff_inset,_0_0_0_1px_rgb(255_255_255_/_30%)] [background:var(--accent)] grid [place-items:center] size-[34px] rounded-[50%] flex-none" aria-hidden="true">
        <svg viewBox="0 0 24 24" focusable="false"><path d="m12 4.2 2.3 4.8 5.2.7-3.8 3.7.9 5.2L12 16.1l-4.6 2.5.9-5.2-3.8-3.7 5.2-.7z" /></svg>
      </span>
      <span className="flex flex-col items-center leading-[1]">
        <span className="brand-stars text-[14px] tracking-[.5em] [opacity:.9] [margin:0_0_3px_.5em] text-(--link)" aria-hidden="true">★ ★ ★</span>
        <span className="brand-name max-[360px]:text-[16px] max-[360px]:tracking-[.01em] max-[601px]:text-[18px] text-(--text) [font:700_22px/1.15_var(--serif)] tracking-[.08em] whitespace-nowrap" translate="no">THE VOTE</span></span></Link>);
}

function AlertsButton() {
  return (<DropdownMenu label="Alerts" align="end" width={320} triggerVariant="icon" triggerClassName="bell" trigger={<Icon name="bell"/>} panel={<>
      <div className="alert-h"><h2>Alerts</h2></div>
      <p className="alert-p">Follow a race or candidate. We email you when a new FEC report, a new candidate filing or certified results are posted.</p>
      <p className="alert-p">Alerts on bills and new laws are coming next.</p>
      <p className="alert-a"><Button variant="primary" size="sm" href="/account">My watchlist</Button></p>
    </>}/>);
}

export function SiteHeader() {
  const state = stateConfig();
  return (<>
      <header className="hdr sticky top-0 z-[40] [background:rgb(20_23_26_/_92%)] [border-bottom:0] [padding-top:env(safe-area-inset-top,_0px)] [backdrop-filter:blur(14px)_saturate(1.3)] [border-bottom-color:var(--border)]">
        <div className="hdr-in max-[360px]:px-4 max-[360px]:gap-0.5 max-[601px]:px-3 max-[601px]:gap-2 flex items-center gap-[20px] [min-height:var(--hdr-h)] [margin:0_auto] [max-width:calc(var(--content)_+_2_*_var(--gutter))] [padding-inline:var(--gutter)]">
          <Brand />
          <PrimaryNav />
          <div className="hdr-end ml-auto flex items-center gap-3 flex-none">
            <SearchButton />
            <AlertsButton />
            <AccountMenu />
            <NavigationDrawer>
              <nav className="mnav [&_h3]:[font:700_16px/1.3_var(--sans)] [&_h3]:[color:var(--ink-2)] [&_h3]:[margin:20px_0_4px] gap-0" aria-label="All sections">
                {[HOME_NAV, ...PRIMARY].map((item) => (<Link key={item.href} className="top" href={item.href}><Icon name={item.icon} size="sm" />{item.label}</Link>))}
                <h3>Your races</h3>
                <YoursLink>{MY_RACES.label}</YoursLink>
                <WhereToVote className="wtv inline-flex items-center gap-[6px] font-semibold" />
                <AccountMenu drawer />
                <h3>More</h3>
                {MORE.map((item) => <Link key={item.id} href={item.href}>{menuLabel(item)}</Link>)}
                <TextLink href={statePath(state)}>All {state.name} races</TextLink>
                <TextLink href="/officeholders">Who holds office now</TextLink>
                <TextLink href="/history">Presidents and Congress, 1789 to now</TextLink>
                <TextLink href="/sources">Where our facts come from</TextLink></nav></NavigationDrawer></div></div>
      </header>
      <CommandPalette index={siteIndex()} />
    </>);
}

export function SiteFooter() {
  const state = stateConfig();
  return (<>
      <footer className="ftr [&_p]:[font-size:16px] [&_p]:[color:var(--text-muted)] [&_p]:[margin-top:12px] [&_p]:[max-width:36ch] [&_.brand-name]:[color:var(--text)] [background:#111417] text-(--text-muted) mt-[96px] [padding:56px_0_32px] [--focus:#fff] [border-top:3px_solid_var(--accent)]">
        <div className="wrap">
          <div className="f-brand [@media(max-width:760px)]:[grid-column:1_/_-1]"><Brand /><p>U.S. Senate and House races in all 50 states. Full ballot guide for {state.name}.</p></div>
          <nav className="f-sections grid [grid-template-columns:1fr_1fr] [gap:0_24px] [align-content:start]" aria-label="Footer sections">{SECTIONS.map((item) => (<Link key={item.id} href={item.href}>{menuLabel(item)}</Link>))}</nav>
          <ul className="f-links flex flex-wrap [gap:0_24px] [list-style:none] p-[0] m-[0] [align-content:start]">
            <li><WhereToVote className={fLinkClasses} /></li>
            <li><TextLink href="/history">History</TextLink></li>
            <li><TextLink href="/sources">Sources</TextLink></li>
            <li><ReportButton>Report an error</ReportButton></li>
            <li><TextLink href="/accessibility">Accessibility</TextLink></li>
            <li><TextLink href="/privacy">Privacy</TextLink></li>
            <li><TextLink href="/terms">Terms</TextLink></li>
            <li><TextLink href="/contact">Contact</TextLink></li>
          </ul>
          <p className="f-base [grid-column:1_/_-1] [border-top:1px_solid_#394149] pt-[20px] max-w-[none]! text-[16px]!">THE VOTE, {state.cycle} elections. Data last checked {dayLabel(DATA_CHECKED)}.</p></div>
      </footer>
      <ReportDialog />
      <Toast />
    </>);
}

const fLinkClasses = "f-link inline-flex items-center gap-[6px] [background:none] [border:0] p-0 text-(--link) underline [text-underline-offset:3px] cursor-pointer min-h-[44px] text-[inherit]";
