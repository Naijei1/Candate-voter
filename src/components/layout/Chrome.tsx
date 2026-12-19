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
    <Link className="brand [@media(max-width:374px)]:gap-[6px] inline-flex items-center gap-[10px] min-h-[44px] flex-none no-underline text-(--text) [@media(max-width:359px)]:gap-[6px]" href="/" aria-label="THE VOTE, home">
      <span className="brand-mark [&_svg]:w-[20px] [&_svg]:h-[20px] [&_svg]:[fill:#fff] [@media(max-width:600px)]:w-[30px] [@media(max-width:600px)]:h-[30px] [@media(max-width:359px)]:w-[28px] [@media(max-width:359px)]:h-[28px] [box-shadow:0_0_0_2px_#fff_inset,_0_0_0_1px_rgb(255_255_255_/_30%)] [background:var(--flag-red)] grid [place-items:center] w-[34px] h-[34px] rounded-[50%] flex-none" aria-hidden="true">
        <svg viewBox="0 0 24 24" focusable="false">
          <path d="m12 4.2 2.3 4.8 5.2.7-3.8 3.7.9 5.2L12 16.1l-4.6 2.5.9-5.2-3.8-3.7 5.2-.7z" />
        </svg>
      </span>
      <span className="flex flex-col items-center leading-[1]">
        <span className="brand-stars text-[14px] tracking-[.5em] [opacity:.9] [margin:0_0_3px_.5em] text-(--flag-red-t)" aria-hidden="true">
          ★ ★ ★
        </span>
        <span className="brand-name text-(--text) [@media(max-width:760px)]:text-[22px] [@media(max-width:374px)]:text-[18px] [font:700_22px/1.15_var(--serif)] tracking-[.08em] whitespace-nowrap [@media(max-width:600px)]:text-[18px] [@media(max-width:359px)]:text-[16px] [@media(max-width:359px)]:tracking-[.01em]" translate="no">
          THE VOTE
        </span>
      </span>
    </Link>
  );
}

function AlertsButton() {
  return (
    <DropdownMenu label="Alerts" align="end" width={320} triggerVariant="icon" triggerClassName="bell [&_.dot]:absolute [&_.dot]:top-[9px] [&_.dot]:right-[10px] [&_.dot]:w-[9px] [&_.dot]:h-[9px] [&_.dot]:rounded-[50%] [&_.dot]:[background:var(--accent)] [&_.dot]:[box-shadow:0_0_0_2px_var(--bg)]" trigger={<Icon name="bell"/>} panel={<>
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
      <header className="hdr sticky top-0 z-[40] [background:rgb(20_23_26_/_92%)] [border-bottom:0] [padding-top:env(safe-area-inset-top,_0px)] [backdrop-filter:blur(14px)_saturate(1.3)] [&_.wrap]:flex [&_.wrap]:items-center [&_.wrap]:gap-[24px] [&_.wrap]:min-h-[72px] [@media(max-width:760px)]:[&_.wrap]:min-h-[60px] [@media(max-width:760px)]:[&_.wrap]:gap-[8px] [border-bottom-color:var(--border)] [@media(max-width:374px)]:[&_.wrap]:gap-[4px] [@media(max-width:760px)]:[&_.srch-b]:hidden [&_.hdr-end_.srch-b]:inline-flex [&_.only-m]:hidden! [@media(max-width:1023px)]:[&_.only-m]:inline-grid!">
        <div className="hdr-in [@media(max-width:600px)]:[padding-inline:12px] [@media(max-width:600px)]:gap-[8px] [@media(max-width:359px)]:[padding-inline:var(--gutter)] [@media(max-width:359px)]:gap-[2px] flex items-center gap-[20px] [min-height:var(--hdr-h)] [margin:0_auto] [max-width:calc(var(--content)_+_2_*_var(--gutter))] [padding-inline:var(--gutter)]">
          <Brand />
          <PrimaryNav />
          <div className="hdr-end [@media(max-width:374px)]:gap-0 [@media(max-width:600px)]:gap-0 ml-auto flex items-center gap-[2px] flex-none">
            <SearchButton />
            <AlertsButton />
            <AccountMenu />
            <NavigationDrawer>
              <nav className="mnav gap-0 [&_a]:flex [&_a]:items-center [&_a]:min-h-[48px] [&_a]:no-underline [&_a]:text-[18px] [&_a]:[border-bottom:1px_solid_var(--line)] [&_a.top]:font-bold [&_h3]:[font:700_16px/1.3_var(--sans)] [&_h3]:text-(--ink-2) [&_h3]:[margin:20px_0_4px] [&_a.top_.ic]:mr-[10px] [&_a.top.wtv_>_.ic:first-child]:mr-[4px] [&_a]:text-(--text) [&_a.top_.ic]:text-(--accent-t)" aria-label="All sections">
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
                <WhereToVote className="wtv inline-flex items-center gap-[6px] font-semibold" />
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
      <footer className="ftr [background:#111417] text-(--text-muted) mt-[96px] [padding:56px_0_32px] [--focus:#fff] [border-top:3px_solid_var(--accent)] [body:has(.hero)_&]:mt-0 [&_.brand-name]:text-(--text) [&_p]:text-[16px] [&_p]:text-(--text-muted) [&_p]:mt-[12px] [&_p]:max-w-[36ch] [&_h2]:[font:700_16px/1.4_var(--sans)] [&_h2]:text-(--text) [&_h2]:mb-[8px] [&_.f-link]:text-left [&_ul_a]:text-(--navy-100) [&_ul_a]:no-underline [&_ul_a]:text-[16px] [&_ul_a]:min-h-[44px] [&_ul_a]:inline-flex [&_ul_a]:items-center [&_.f-link]:text-(--text) [&_.f-link]:no-underline [&_.f-link]:text-[16px] [&_.f-link]:min-h-[44px] [&_.f-link]:inline-flex [&_.f-link]:items-center [&_ul_a:hover]:underline [&_ul_a:hover]:text-(--text) [&_.f-link:hover]:underline [&_.f-link:hover]:text-(--text) [@media(max-width:760px)]:[padding-bottom:calc(96px_+_env(safe-area-inset-bottom))] [@media(max-width:760px)]:pt-[40px] [@media(max-width:760px)]:[&_.wrap]:grid-cols-[minmax(0,_1fr)] [@media(pointer:coarse)]:[&_ul_a]:min-h-[44px] [@media(pointer:coarse)]:[&_ul_a]:inline-flex [@media(pointer:coarse)]:[&_ul_a]:items-center [@media(pointer:coarse)]:[&_.f-link]:min-h-[44px] [@media(pointer:coarse)]:[&_.f-link]:inline-flex [@media(pointer:coarse)]:[&_.f-link]:items-center [&_.f-links_.wtv]:text-(--navy-100) [body:has(.home)_&]:mt-0 [&_.f-links_a]:text-(--text) [&_.f-links_a]:min-h-[44px] [&_.f-links_a]:inline-flex [&_.f-links_a]:items-center [&_.f-links_a]:text-[16px] [@media(max-width:900px)]:[&_.wrap]:grid-cols-[1fr_1fr] [&_.f-links]:grid [&_.f-links]:grid-cols-[repeat(2,_minmax(0,_1fr))] [&_.f-links]:[gap:0_32px] [&_.f-links_.wtv]:whitespace-nowrap [&_.wrap]:grid [&_.wrap]:grid-cols-[minmax(0,_1.2fr)_minmax(0,_2fr)_minmax(0,_2fr)] [&_.wrap]:gap-[32px] [&_.wrap]:[align-items:start] [&_.f-sections]:grid [&_.f-sections]:grid-cols-[repeat(2,_minmax(0,_1fr))] [&_.f-sections]:[gap:0_32px] [&_.f-sections]:[align-content:start] [&_.f-links]:[align-content:start] [&_.f-links_li]:max-w-[none] [&_.f-sections_a]:no-underline [&_.f-links_a]:no-underline [&_.f-sections_a:hover]:underline [&_.f-links_a:hover]:underline [&_.f-links_.wtv_.ic:first-child]:hidden [&_.f-base]:[grid-column:1_/_-1] [&_.f-base]:max-w-[none] [@media(max-width:900px)]:[&_.f-brand]:[grid-column:1_/_-1] [@media(max-width:900px)]:[&_.f-base]:[grid-column:1_/_-1] [@media(max-width:560px)]:[&_.wrap]:grid-cols-[1fr]! [@media(max-width:560px)]:[&_.wrap]:gap-[24px] [@media(max-width:560px)]:[&_.f-sections]:[gap:0_16px] [@media(max-width:560px)]:[&_.f-links]:[gap:0_16px] [&_.f-link]:whitespace-nowrap [&_.f-link]:gap-[6px] [@media(max-width:400px)]:[&_.f-link_>_svg:first-child]:hidden [@media(max-width:400px)]:[&_.f-link_>_.ic:first-child]:hidden">
        <div className="wrap [@media(max-width:760px)]:[padding-inline:16px] [margin:0_auto] [max-width:calc(var(--content)_+_2_*_var(--gutter))] [padding-inline:var(--gutter)] [&.page-top]:[padding-top:var(--page-top)] [&.page-top_>_h1:first-child]:mt-0 [&.page-top_>_.crumbs_+_h1]:mt-0">
          <div className="f-brand [@media(max-width:760px)]:[grid-column:1_/_-1]">
            <Brand />
            <p>U.S. Senate and House races in all 50 states. Full ballot guide for {state.name}.</p>
          </div>
          <nav className="f-sections [&_a]:text-(--text) [&_a]:min-h-[44px] [&_a]:inline-flex [&_a]:items-center [&_a]:text-[16px] grid [grid-template-columns:1fr_1fr] [gap:0_24px] [align-content:start]" aria-label="Footer sections">
            {SECTIONS.map((item) => (
              <Link key={item.id} href={item.href}>
                {menuLabel(item)}
              </Link>
            ))}
          </nav>
          <ul className="f-links flex flex-wrap [gap:0_24px] [list-style:none] p-[0] m-[0] [align-content:start]">
            <li>
              <WhereToVote className={fLinkClasses} />
            </li>
            <li>
              <Link href="/history">History</Link>
            </li>
            <li>
              <Link href="/sources">Sources</Link>
            </li>
            <li>
              <ReportButton className={fLinkClasses}>Report an error</ReportButton>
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
          <p className="f-base [grid-column:1_/_-1] [border-top:1px_solid_#394149] pt-[20px] max-w-[none]! text-[16px]!">
            THE VOTE, {state.cycle} elections. Data last checked {dayLabel(DATA_CHECKED)}.
          </p>
        </div>
      </footer>
      <ReportDialog />
      <Toast />
    </>
  );
}

const fLinkClasses = [
  "f-link inline-flex items-center gap-[6px] [background:none] [border:0] p-0 text-(--link) underline",
  "[text-underline-offset:3px] cursor-pointer min-h-[44px] text-[inherit]",
].join(" ");
