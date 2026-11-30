# THE VOTE

THE VOTE is a guide to Kentucky’s U.S. Senate and House races. The v12 design (approved mockups in the `r2/site` archive) is the visual spec; v13 simplified the flow after a UX audit; v14 tightened phone and desktop layouts after a UI review. Lead with the race, person, filing or source the reader came for. Say plainly when a record is missing.

## Color

Use the roles in `src/app/globals.css`; never hard-code a hex in a component. Navy `#142B49` (`--navy-800`) is the primary: buttons, the selected segment, the selected district and county, current navigation. Crimson `#a8123e` (`--red-600`) is the accent: the flag and small emphasis. Light pages are white with `--band` `#F6F8FB` sections; ink is `#161C29` and muted text `#525E73`. Dark mode (`[data-theme="dark"]`, toggled in the header and stored as `tv-theme`) uses `#0A1628` with `#112342` surfaces, ink `#EAF0F8`, muted `#B7C4D8`, links `#A9C5F2` and accent text `#F0728F`.

Crimson is for the brand and active states only. Party tags are outlined chips that always carry the party name: Republican `#9A3412` (rust, well away from the crimson), Democratic `#1F4E99`, Kentucky Party green, Libertarian ochre, Independent slate and write-in slate with a dashed border; dark mode uses light tints of the same hues. Each meets AA in both themes. Never colour a map by party. Maps use navy tints (`--map-0`, `--map-1`), `--map-hover` on hover or focus and `--map-on` for the selection.

Tailwind’s `@theme` tokens (`--color-navy`, `--color-ink`, …) point at these roles so admin and account views follow the brand and dark mode.

## Type and space

Source Serif 4 sets display and section titles; Public Sans sets reading text at 16px on desktop, with 14px card meta (dates, districts, sources); muted subcopy is never below 16px on phones. Both load through `next/font` (self-hosted, no external requests). Scale 14 / 18 / 22 / 28 / 35 / 44 / 55. Space 4 / 8 / 12 / 16 / 24 / 32 / 48 / 64 / 96. Radius 6 / 10 / 16 / pill. One shadow token (`--shadow`) and one for popovers (`--shadow-pop`). Money and dates use tabular numerals (`.num`).

Word budget: about 50 words on a phone’s first screen and about 80 on desktop. No disclaimers.

## Chrome

One list of section names (`src/lib/tv/nav.ts`) feeds the header, the phone menu and the tab bar: My races, News, Campaign money, Search. The header holds THE VOTE wordmark with the red/white flag, those sections, “Where to vote” (the state’s official lookup), a labeled Search button and a labeled “Dark mode” switch. Phones drop the header Search button (the tab bar has it). Phones get a menu sheet (the same sections, Where to vote, then All Kentucky races, Who holds office now, Where our facts come from, Dark mode) and the five-tab bar: Home, My races, News, Campaign money, Search. Tab-root pages (My races, News, Campaign money, Search) have no breadcrumb and carry `page-root`; breadcrumbs appear only on deeper pages and run Home › My races › race › candidate or Compare; “My races” opens the saved county. The footer sits at the bottom of short pages. The footer has seven links. The tab bar hides while the on-screen keyboard is open. The footer is the dark navy band with a white focus ring. An offline notice appears at the top of `main` when the connection drops.

## Home

The hero is a CSS line drawing of the country with the available state lit (`hero-b`), headed “Your U.S. Senate and House races”, then one line that leads with the result (`heroLine`: “Kentucky, 2026. The election is over. Pick your county to see who won.”) and the county chips (quick counties and “Another county”) that open My races. It stays under about 55% of a phone screen and about 420px tall on desktop. It pauses off screen and when the tab is hidden, and is still under reduced motion. There is no pause button and no ZIP field. Then, with no gap: the election status line (`ElectionStatus`: “Kentucky’s general election was Tuesday, November 3, 2026. It is over.”, See official results, Where to vote) and one line naming the sources the site uses, with “All sources”.

## Finding your races

The flow is county, then My races. `/ballot` is a county combobox with quick picks and a county map. A county in more than one district asks which district is on the voter card, links the county clerk and offers “Show both”. The choice is saved on the device (`tv-place`) and drives “Your races” everywhere. No address or ZIP code is ever asked for.

## State pages

`/states` lists every state; `/states/{st}` serves a covered state (Statewide, Congressional and County views, key dates with “See official results”) or an uncovered state (district outlines and “Awaiting verified filings”). Key dates are plain dates (“Tuesday, November 3, 2026”), never “Held” or “Next”. `/states` is not linked from navigation.

## Race, candidate and compare

- Candidate rows (`RaceCards`, used on My races, race and state pages): one row per candidate with a 56px photo, the name (two lines at most), the party tag and “Won” beside the name in the heading face; the winner is first with a navy left border. The whole row links to the profile. Rows stack on phones and sit side by side on desktop.
- My races: title, “Fayette County · Change”, then one note (`ElectionNote`: “Election over. Winners marked Won. See official results”). Each race has candidate rows, then Compare (outline), one “Campaign money” link for the race and Follow.
- Race pages: title, the result note, the candidate rows, Compare (outline) and Follow, then tabs across the full width: Issues (first full sentence per candidate, every candidate a column, “Not in our records” where we have nothing; sources are small inline links), Voting record, Money, News. One Ask panel follows the tabs.
- Candidate pages: party, office and filing date on one line under the name, then a slim sticky “On this page” row. Key facts (one office or career fact), more facts under “More about”, sources under “Sources”, then their own words in a two-column grid (one column on phones), money, and collapsed news, record, endorsements. Endorsements and News are hidden when there are none. Jump links use the section headings’ exact words.
- Compare shows full sentences. On phones each point stacks one candidate over the other under a sticky header with both names. “Change <name>” buttons swap a candidate; there is no bare swap icon.
- Each source line sits inside the box with the statements it covers.

## Money

Campaign money (`/finance`) shows the Senate race and the saved House districts; chips add other races (selected chips are filled navy, the rest outlined; one scrolling row with a fade on phones). Without a saved county, “Pick your county” is a filled chip. Each campaign is one row: name and party, amount raised, its largest source in plain words, then “Who gives to <name>”. Totals use one format (`shortMoney`): millions to one decimal (“$7.2 million”), smaller sums to the nearest thousand. That page lists sources largest first (Individual people; Political action committees (PACs) and other groups; The candidate’s own money; Loans, transfers and refunds) with dollar amounts only, then groups that gave, then per-report detail collapsed. Bars use ink patterns so they work without colour, and carry no percentages. FEC filing numbers sit under “Sources”. Outside spending reads “For/Against <name>” under “Outside groups”. Figures come from `data/ky-fec-breakdown.json`, refreshed from the FEC API by `npm run refresh:fec-breakdown`.

## News

`/news` has Your feed and All, a topic chip row (only topics with stories) and a race select; on wide screens these sit in a right rail. Each story shows one type tag, its districts as small plain text, and the headline with a separate outside-link icon. Stories without an image let the headline take the full width.

## Search

The search field reads “Name or district”. Before a search it suggests the county chips and the seven race links.

## Results

Winners and result-revealing headlines sit behind one flag: `display` in `data/ky-2026-general-winners.json`, on since Nov 28, 2026. Pages show only a “Won” label, never numbers, percentages or margins.

## Accessibility

WCAG AA in both themes. A 3px focus ring (`--focus`) 2px off the element; white on the footer and hero. District maps draw focus on the path and are ordered links; county maps pair with a select. Controls are at least 44px. Outside links open in a new tab with `rel="noopener"` and a visually hidden “(opens in new tab)” (`ExtLink`). Reduced motion removes the hero drawing and transitions. Check reflow at 320px.
