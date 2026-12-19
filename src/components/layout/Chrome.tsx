import { Button, DropdownMenu } from "@/components/ui";
import { AccountMenu } from "../site/AccountMenu";
import Link from "next/link";
import { dayLabel } from "@/lib/format";
import { stateConfig, statePath } from "@/lib/states";
import { HOME_NAV, MY_RACES, PRIMARY, MORE, menuLabel, SECTIONS } from "@/lib/tv/nav";
import { siteIndex } from "@/lib/tv/site-index";
import { CommandPalette, SearchButton } from "@/components/tv/client/CommandPalette";
import { NavigationDrawer } from "@/components/tv/client/NavigationDrawer";
import { PrimaryNav } from "@/components/tv/client/PrimaryNav";
import { ReportButton, ReportDialog } from "@/components/tv/client/Report";
import { Toast } from "@/components/tv/client/Toast";
import { YoursLink } from "@/components/tv/client/Yours";
import { Icon } from "@/components/ui/Icon";
import { WhereToVote } from "@/components/tv/Status";

const DATA_CHECKED = "2026-11-22";

function Brand() {
  return (
    <Link className="brand" href="/" aria-label="THE VOTE, home">
      <span className="brand-mark" aria-hidden="true">
        <svg viewBox="0 0 24 24" focusable="false">
          <path d="m12 4.2 2.3 4.8 5.2.7-3.8 3.7.9 5.2L12 16.1l-4.6 2.5.9-5.2-3.8-3.7 5.2-.7z" />
        </svg>
      </span>
      <span className="brand-txt">
        <span className="brand-stars" aria-hidden="true">
          ★ ★ ★
        </span>
        <span className="brand-name" translate="no">
          THE VOTE
        </span>
      </span>
    </Link>
  );
}

function AlertsButton() {
  return (
    <DropdownMenu label="Alerts" align="end" width={320} triggerVariant="icon" triggerClassName="bell" trigger={<Icon name="bell"/>} panel={<>
      <div className="alert-h">
        <h2>Alerts</h2>
      </div>
      <p className="alert-p">Follow a race or candidate. We email you when a new FEC report, a new candidate filing or certified results are posted.</p>
      <p className="alert-p">Alerts on bills and new laws are coming next.</p>
      <p className="alert-a">
        <Button variant="primary" size="sm" href="/account">
          My watchlist
        </Button>
      </p>
    </>}/>
  );
}

export function SiteHeader() {
  const state = stateConfig();
  return (
    <>
      <header className="hdr">
        <div className="hdr-in">
          <Brand />
          <PrimaryNav />
          <div className="hdr-end">
            <SearchButton />
            <AlertsButton />
            <AccountMenu />
            <NavigationDrawer>
              <nav className="mnav" aria-label="All sections">
                <Link className="top" href={HOME_NAV.href}>
                  <Icon name={HOME_NAV.icon} size="sm" />
                  {HOME_NAV.label}
                </Link>
                {PRIMARY.map((item) => (
                  <Link key={item.id} className="top" href={item.href}>
                    <Icon name={item.icon} size="sm" />
                    {item.label}
                  </Link>
                ))}
                <h3>Your races</h3>
                <YoursLink>{MY_RACES.label}</YoursLink>
                <WhereToVote className="wtv" />
                <AccountMenu drawer />
                <h3>More</h3>
                {MORE.map((item) => <Link key={item.id} href={item.href}>{menuLabel(item)}</Link>)}
                <Link href={statePath(state)}>All {state.name} races</Link>
                <Link href="/officeholders">Who holds office now</Link>
                <Link href="/history">Presidents and Congress, 1789 to now</Link>
                <Link href="/sources">Where our facts come from</Link>
              </nav>
            </NavigationDrawer>
          </div>
        </div>
      </header>
      <CommandPalette index={siteIndex()} />
    </>
  );
}

export function SiteFooter() {
  const state = stateConfig();
  return (
    <>
      <footer className="ftr">
        <div className="wrap">
          <div className="f-brand">
            <Brand />
            <p>U.S. Senate and House races in all 50 states. Full ballot guide for {state.name}.</p>
          </div>
          <nav className="f-sections" aria-label="Footer sections">
            {SECTIONS.map((item) => (
              <Link key={item.id} href={item.href}>
                {menuLabel(item)}
              </Link>
            ))}
          </nav>
          <ul className="f-links">
            <li>
              <WhereToVote className="f-link" />
            </li>
            <li>
              <Link href="/history">History</Link>
            </li>
            <li>
              <Link href="/sources">Sources</Link>
            </li>
            <li>
              <ReportButton className="f-link">Report an error</ReportButton>
            </li>
            <li>
              <Link href="/accessibility">Accessibility</Link>
            </li>
            <li>
              <Link href="/privacy">Privacy</Link>
            </li>
            <li>
              <Link href="/terms">Terms</Link>
            </li>
            <li>
              <Link href="/contact">Contact</Link>
            </li>
          </ul>
          <p className="f-base">
            THE VOTE, {state.cycle} elections. Data last checked {dayLabel(DATA_CHECKED)}.
          </p>
        </div>
      </footer>
      <ReportDialog />
      <Toast />
    </>
  );
}
