# THE VOTE

THE VOTE is a guide to Kentucky’s U.S. Senate and House races. v15 is a hybrid rebuild against the 30-slide design brief: a dark, editorial front page in eight sections, on top of the same data, API routes and inside pages as v14. Lead with the race, person, filing or source the reader came for. Say plainly when a record is missing, and mark anything we do not have yet as “Coming next”.

## Color

The site ships in one theme, the dark one (`<html data-theme="dark">`, no toggle). The light tokens (`:root`) are kept in step and are checked with axe by setting `data-theme="light"`, so a toggle can be added later without a palette change. Use the roles in `src/app/globals.css`; never hard-code a hex in a component. The palette is neutral on purpose (v16): no navy ground, no crimson, and no party color in the interface.

- Dark: background `#14171A` (`--bg`), band `#191E24` (alternate home sections), surface `#1D232A`, raised `#283039`, border `#3B4552`, strong border `#7A8591`. Cream `#F6F1E7` (`--cream`) for headings, the hero and big numbers; body text `#F5F6F7`; muted `#C3C9D1`.
- Accent flag blue `#2F63D8` (`--accent`, hover `#2553BD`) with white text on it (`--on-accent`): primary buttons, the selected tab or pill, the “Live” dot and the hot money stat. Links, eyebrows and accent-coloured text are `#8FB2FF` (`--link`, `--accent-t`). Flag red `#D32F42` (text `#FF5A6A`) is only for brand moments: the logo roundel and stars, the hero rule, the header stripe and the live dot; never for data, buttons or errors. Success `#6CCB96`, warning `#F0A93B`, danger `#FF8F85`; red is for errors only.
- Focus: a 3px white ring (`--focus`) with a 2px `#14171A` gap (`--focus-gap`).
- Party is a neutral chip (`--chip-bg` `#242A30`, `--chip-text` `#E6E8EB`, `--chip-border` `#7A8591`) with a letter (R, D, I, L, K, W) and the full party name. Party color appears only as an optional 6px stripe: Republican `#D98B7E`, Democratic `#9AA3B5` (a desaturated slate blue, so it does not read as the brand blue), Independent `#B8A8D8` (`--party-r/-d/-i`). `--rep-t` and `--dem-t` are now the neutral chip text.
- Maps and charts use one blue hue from dark to light (states `#2B3B5E`, Kentucky `#5C8DF0`, chart ramp `#4470D6`→`#C2D4FF`) (`--map-0…2`, `--map-hover`, `--ramp-1…4`). Party never colors a map: on the Kentucky district map a Republican win and a Democratic win are two lightness steps of the same hue, with the legend beside it. Kentucky on the U.S. map is the lighter blue-gray with a white outline, never red.
- Light: background `#FAF8F4`, surface `#FFFFFF`, text `#1A1D21`, muted `#4A525B`, accent navy `#1F3A7A` (white text), link `#1F3A7A`. The header, hero, footer, phone menu and tab bar stay dark in both themes.
- Tailwind’s `@theme` tokens (`--color-navy`, `--color-brand-red`, `--color-party-dem`, …) point at these roles so admin and account views follow. The old `--navy-*` names are now a neutral charcoal ramp and `--red-*` is the flag-blue ramp.

## Type and space

Source Serif 4 sets display and section titles; Public Sans sets reading text at 16px or more on desktop and phones, with 14px as the smallest text. Scale 14 / 16 / 18 / 22 / 28 / 36 / 48 (the hero wordmark is the one display size above it), weights 400, 600 and 700 only, body line-height 1.5 and headings 1.15 to 1.2. Both load through `next/font` (self-hosted, no external requests). Money and dates use tabular numerals (`.num`); the money ticker uses the monospace stack. Space 4 / 8 / 12 / 16 / 24 / 32 / 48 / 64 / 96. Radius 6 / 10 / 16 / pill.

Each homepage section opens with the same left-aligned lead (`SectionLead`): a serif headline and one short line, with its “more” link on the right. No eyebrows, glows, gradients or two-colour headlines; only the hero is centred. Keep copy brief: about 50 words on a phone’s first screen, 80 on desktop. No disclaimers.

## Chrome

One list of section names (`SECTIONS` in `src/lib/tv/nav.ts`) feeds the header, the phone menu, the phone tab bar, the footer and the homepage eyebrows: Election Map, AI Tool, News, Finances, Races to Watch, Compare, Affects Me, Podcast & Videos. Each has a full page (`/states/ky`, `/ask`, `/news`, `/finance`, `/races`, `/compare`, `/affects-me`, `/videos`) and a homepage anchor.

- Header (sticky, `.hdr`): the flag-blue roundel with a white star, three small stars and THE VOTE; the eight tabs with a flag-blue underline on the current section (`aria-current="page"`; on the homepage the section in view gets `data-inview`); then Search (icon button that opens the command palette), the alerts bell (a dialog listing the alerts that exist and the ones coming next) and Sign in. Below 1240px the tabs move into the menu sheet.
- Phones: brand, Search, bell, a Sign in icon (hidden under 360px; it is in the menu) and the menu sheet (all eight sections, then My races, Where to vote, Sign in, and the footer links). The tab bar is Home plus Election Map, AI Tool, News and Finances; it hides while the on-screen keyboard is open.
- Footer: the brand, the eight sections, Where to vote and the seven site links, and the data date.
- No About page or link anywhere.

## Home

`src/app/page.tsx` renders eight server sections from `src/components/tv/home`, with client islands in `src/components/tv/client/home` and view models in `src/lib/tv/home.ts`.

1. Hero: THE VOTE over the archive film (`/video/vote-hero.*`, credits on `/videos`), the tagline “Every race. Every candidate. Every dollar. From your school board to the White House.”, “Live now: Kentucky’s U.S. Senate and House races.”, Use My Location (browser location → `districtFromPoint`) and See My Races (saved county or `/ballot`). The film pauses off screen and when the tab is hidden, never autoplays under reduced motion or Save-Data, and has a visible Pause film / Play film button. The election status line (`ElectionStatus`, with “See official results” and Where to vote) sits right under the hero.
2. Election Map: a geographic U.S. map with every state’s real outline (`UsGeoMap`: Census boundaries from us-atlas in Albers USA, Alaska and Hawaii inset, server-rendered; `UsGeoMapControls` adds the client behavior). Kentucky is red and zooms in until it fills the frame the district map uses, the district map fades in over it, and focus moves to the Federal tab. “Back to the U.S. map” plays the zoom in reverse and returns focus to Kentucky. Both are instant under reduced motion. Every other state says “Coming soon” and opens its outline-only preview page. Never use a square or hex tile grid. Inside Kentucky, a Federal / State Officers / Local tablist: House districts (party fill, labels inside, ordered links) or the Senate seat; statewide officers with “Next election: November 2027” and no invented 2027 candidates; a county map and select with the county clerk link and a “Coming next” full county ballot.
3. AI Tool: one question box posting to `/api/chat`, suggested questions built from real records (one is highlighted in turn; hover, focus, reduced motion or “Stop highlighting questions” stops it), three cards and a link to `/ask`. If the model is unavailable it says so and links to the records-only answer.
4. News: two rows of real stories from `newsFeed()`, moving in opposite directions. Each row is a `MotionGroup`: it pauses on hover, focus, off screen or with its Pause button, and stands still (scrollable) under reduced motion. The duplicate copy that makes the loop is `inert` and `aria-hidden`.
5. Finances: an FEC money ticker (focusable, pausable), four stats (raised, spent, cash on hand, outside money), Senate raised vs spent bars, where the money comes from, and the most outside money by candidate. Source line inside the section.
6. Races to Watch: ruled rows (race, the two leading candidates with neutral party labels, “Won”), open seats first, with reasons taken from our facts.
7. Compare: race and two candidate selects, five issues side by side with sourced statements, “Both on record / Only X on record / Not on record” chips, and AI “differ / agree” lines only when `/api/compare` returns validated claims. “Contact a candidate with AI” is a draft-only dialog that says it is coming next and links official websites.
8. Affects Me: ZIP code → races through the existing lookup (`findRacesByZip` server action), “Find My Statutes” marked Coming next, and the alert types that exist today (new FEC report, candidate filing, certified results) beside bill alerts marked Coming next.

## Finding your races

Three ways in: Use My Location, a ZIP code, or the county guide at `/ballot`. ZIP and location go through the existing lookups only; when a ZIP spans districts or the lookup is unavailable, say so and offer the county guide. The county guide asks which district is on the voter card when a county is split. The choice is saved on the device (`tv-place`) and drives “My races” everywhere.

## Inside pages

Race, candidate, compare, money, news, search, state and county pages keep their v14 structure and pick up the dark theme through the shared roles. Rules that still hold: candidate rows with photo, name, party name and “Won”; compare shows full sentences and stacks on phones; sources sit under a “Sources” toggle and inside the box they cover; Endorsements and News are hidden when there are none; money uses `shortMoney` (“$12.5 million”) and bars carry no percentages on candidate pages.

- Race (`/races/[id]`): crumbs Home › Election Map › Federal › seat. The main column holds the head-to-head (big portraits with party rings, the party name in text, “Won”, FEC Raised / Spent / Cash on hand, endorsements only when we have some), then issue rows (candidate A | issue | candidate B, stacked on phones), Report (agree and differ lines only from validated `/api/compare` claims), and Contact & social (official website and social links; posts marked Coming next). “Ask about this race” (`RaceAsk`) is docked on the right through `/api/chat` with the race id, and moves under the main column on phones.
- News (`/news`): a three-column card grid (two columns, then one, as the page narrows). Cards in a row share one height. One toolbar holds search, a Level menu and a Lean menu. Race, source and topic sit behind Filters. Set my county (or My races) stays on the story-count line. Every card is left-aligned: the photo when we have one, the headline, the date and source, and a lean label (MBFC or AllSides rating from `src/lib/news/sources.ts`, or “Official statement”). No overlay badges and no invented photos. House office pages whose title is only a Kentucky county sit under the grid as earlier district pages, still linked. Below that, the state outlet directory keeps three liberal and three conservative outlets side by side with each outlet’s reuse terms. We show headlines only from outlets whose terms allow it; ask-first and commercial-prohibited outlets (Kentucky Center for Economic Policy) are link-only. Article text is never copied and news is never given to the AI Tool.
- Local (`/local`, `/local/[county]`, and the Local tab on state pages): office types come from `src/lib/local/offices.ts` (the 50-state taxonomy in `data/local-offices-by-state.json`), filtered by All / County / City / Judicial / School / Special Districts chips. Each office says “Who is running” is Coming next; county pages say “Official county clerk ballots” are coming next and link the county clerk and the state’s voter lookup.
- Local governments (`/states/[state]/local-governments`, plus a “Local governments” section on every state page, `/local` and each Kentucky county page): 93,048 Census records read on the server from `data/local-governments/<state>.json` through `src/lib/local/governments.ts`. Never import that module or those files from a client component. Blanks stay blank; show counts and office titles only, never officeholder names. Rebuild with `python3 scripts/build-local-governments.py` (see `docs/local-governments.md`). The Ask tool is `get_local_governments`.
- AI Tool (`/ask`) and Compare (`/compare`) reuse the homepage AskBox and Compare sections with crumbs and links between them.

## Honest states

Never invent data: no polls, ratings, 2027 challengers, county ballots, bills, statutes, social posts or podcast episodes we do not have. Use a “Coming next” chip (`.soon`) with one plain sentence instead. Examples of real alerts carry their real dates.

## Results

Winners and result-revealing headlines sit behind one flag: `display` in `data/ky-2026-general-winners.json`, on since Nov 28, 2026. Pages show only a “Won” label, never vote counts, percentages or margins.

## Motion

Allowed motion: the hero film, the two news rows, the money ticker, the AI question highlight and the map zoom. Every one of them has a visible pause control or stops on hover and focus, pauses off screen, and is still under `prefers-reduced-motion: reduce`.

## Accessibility

WCAG 2.2 AA; axe reports 0 violations on the homepage (including the zoomed map tabs and the contact dialog) and every section page at 1280px and 390px. A 3px `--focus` ring 2px off the element. Controls are at least 44px; small states on the U.S. map get enlarged hit areas, and the “Zoom into Kentucky” card button is the large alternative (the section has one map call to action). The U.S. map holds one tab stop and arrow keys move to the nearest state in that direction; hover and keyboard focus are redrawn on top of the outline (white for hover, `--focus` for focus); tab panels are labelled; district maps are ordered links with labels inside; county maps pair with a select. Accessible names start with the visible text. Outside links use `ExtLink`. Check reflow at 320px.

## Layout rules (v19)
- One gutter: 40px (16px at 760px and below) for the header, hero controls, page container and footer; content max 1200px.
- Centre only the hero and single-widget sections (Ask, Compare); other home section headings are left-aligned. Centred blocks drop the 65ch reading cap.
- Two radii: 12px for cards and 999px for buttons and chips (4px for tiny data labels and swatches). Cards are surface steps, not outlines; borders only on controls.
- Only the header keeps the red-white-blue stripe; home sections alternate charcoal and band. Most home sections have no eyebrow.
- Hero film: graded `saturate(1.12) contrast(1.08) brightness(1.1)` under a centre scrim, red/blue side washes capped at 18%, and a fade to `#14171A`. It pauses off screen, in a hidden tab, and is not loaded under reduced motion.

## Editorial layout rules (December 2026 pass)

- Everything except the hero is left-aligned on the 40px gutter (16px on phones). Page titles sit 40px below the header (24px on phones) via `.page-top`.
- Lists of things (states, local offices, local governments, races, news, PACs) are ruled rows or tables (`.rtab`, `.ruled-l`, `.rws`), not cards. Cards are only for self-contained objects such as a candidate.
- Members of Congress on state pages are framed cards (`.frame`), grouped by chamber.
- Filters are underlined text tabs (`.utabs`, or `.chip[aria-pressed]` inside a filter group), not pills.
- Unbuilt features use `NextNote` (`src/components/tv/bits.tsx`): at most one “Coming next” note per page, never inside a sentence.
- Paragraphs with a class are not capped at 65ch; only plain prose and `.lede` are.
