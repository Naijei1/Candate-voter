import { TextLink, NavigationLink as Link } from "@/components/ui/TextLink";
import { Button, DropdownMenu, Icon } from "@/components/ui";
import { AccountMenu } from "../site/AccountMenu";
import { dayLabel } from "@/lib/format";
import { stateConfig, statePath } from "@/lib/states";
import { HOME_NAV, MY_RACES, PRIMARY, MORE, menuLabel, SECTIONS } from "@/lib/tv/nav";
import { siteIndex } from "@/lib/tv/view";
import { CommandPalette, SearchButton, NavigationDrawer, PrimaryNav } from "@/components/tv/client/NavigationDrawer";
import { ReportButton, ReportDialog } from "@/components/tv/client/Report";
import { Toast, YoursLink } from "@/components/tv/client/Follow";

import { WhereToVote } from "@/components/tv/RaceCard";

const DATA_CHECKED = "2026-11-22";

function Brand() {
  return (<Link className="brand" href="/" aria-label="THE VOTE, home">
      <span className="brand-mark" aria-hidden="true"><svg viewBox="0 0 24 24" focusable="false"><path d="m12 4.2 2.3 4.8 5.2.7-3.8 3.7.9 5.2L12 16.1l-4.6 2.5.9-5.2-3.8-3.7 5.2-.7z" /></svg></span>
      <span className="flex flex-col items-center leading-none">
        <span className="brand-stars" aria-hidden="true">★ ★ ★</span><span className="brand-name" translate="no">THE VOTE</span></span></Link>); }

function AlertsButton() {
  return (<DropdownMenu label="Alerts" align="end" width={320} triggerVariant="icon" triggerClassName="bell" trigger={<Icon name="bell"/>} panel={<><h2>Alerts</h2>
      <p className="muted">Follow a race or candidate. We email you when a new Federal Election Commission report, a new candidate filing or certified results are posted.</p>
      <p className="muted">Alerts on bills and new laws are coming next.</p>
      <p className="mt-3"><Button variant="primary" size="sm" href="/account">My watchlist</Button></p></>}/>); }

export function SiteHeader() {
  const state = stateConfig();
  return (<>
    <header className="mast"><div className="wrap bar"><Brand /><PrimaryNav /><div className="actions"><SearchButton /><AlertsButton /><AccountMenu />
      <NavigationDrawer>
        <nav className="drawer" aria-label="All sections">
          {[HOME_NAV, ...PRIMARY].map((item) => (<Link key={item.href} className="flex gap-2 items-center" href={item.href}><Icon name={item.icon} size="sm" />{item.label}</Link>))}
          <h3>Your races</h3><YoursLink>{MY_RACES.label}</YoursLink><WhereToVote className="inline-flex items-center gap-1.5 font-semibold" /><AccountMenu drawer />
          <h3>More</h3>
          {MORE.map((item) => <Link key={item.id} href={item.href}>{menuLabel(item)}</Link>)}
          <TextLink href={statePath(state)}>All {state.name} races</TextLink>
          <TextLink href="/officeholders">Who holds office now</TextLink>
          <TextLink href="/history">Presidents and Congress, 1789 to now</TextLink>
          <TextLink href="/sources">Where our facts come from</TextLink>
        </nav>
      </NavigationDrawer></div></div></header>
    <CommandPalette index={siteIndex()} />
  </>);
}

export function SiteFooter() {
  const state = stateConfig();
  return (<>
    <footer className="foot"><div className="wrap">
          <div className="intro"><Brand /><p>U.S. Senate and House races in all 50 states. Full ballot guide for {state.name}.</p></div>
          <nav className="directory" aria-label="Footer sections">{SECTIONS.map((item) => (<Link key={item.id} href={item.href}>{menuLabel(item)}</Link>))}</nav>
          <ul className="directory">
            <li><WhereToVote /></li>
            {["History", "Sources", "Report an error", "Accessibility", "Privacy", "Terms", "Contact"].map(label => (
              <li key={label}>{label === "Report an error" ? <ReportButton>{label}</ReportButton> : <TextLink href={`/${label.toLowerCase()}`}>{label}</TextLink>}</li>))}
          </ul>
          <p className="credit">THE VOTE, {state.cycle} elections. Data last checked {dayLabel(DATA_CHECKED)}.</p></div></footer><ReportDialog /><Toast />
  </>);
}
