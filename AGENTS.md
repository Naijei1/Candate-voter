# THE VOTE

Read [DESIGN.md](DESIGN.md) before changing the interface. The shared theme lives in `src/app/globals.css`; components live in `src/components/tv` (homepage sections in `src/components/tv/home`, client pieces in `src/components/tv/client` and `src/components/tv/client/home`) and view models in `src/lib/tv` (homepage data in `src/lib/tv/home.ts`).

- Cover Kentucky federal races only. Keep About out of the site and navigation. Public pages work without signing in; Sign in in the header only opens the existing email alerts account. Follows and the saved county stay on the device.
- Preserve THE VOTE with the red roundel star and three stars. The site is dark only: navy `#0A1A33` background, red `#D21F3C` accent and primary buttons, white text, Democratic blue `#3D7BE0` and Republican red `#D21F3C` for party rings, labels and map fills. Party labels always spell out the party name.
- Never invent data. No made-up polls, ratings, 2027 challengers, county ballots, bills, statutes, social embeds or podcast episodes. When something is not built or not in our records, show a “Coming next” chip or say the record is missing. Keep copy brief and factual (about 50 words on a phone’s first screen, 80 on desktop). Avoid disclaimers and placeholder content.
- The homepage has eight sections in this order: Hero, Election Map, AI Tool, News, Finances, Races to Watch, Compare, Affects Me. Use one set of section names everywhere, from `SECTIONS` in `src/lib/tv/nav.ts`: Election Map, AI Tool, News, Finances, Races to Watch, Compare, Affects Me, Podcast & Videos. The phone tab bar is Home plus Election Map, AI Tool, News and Finances. The header has Search, the alerts bell and Sign in.
- Finding races: Use My Location, ZIP code and the county guide are all allowed. ZIP and location use the existing lookups only (`findRacesByZip`, `districtFromPoint`, `/api/v1/lookup/zip`); never guess a district on the client. “Where to vote” links to the state’s official voter lookup (`voterInfo` in `src/lib/states.ts`); keep no polling-place data of our own. No Polls or Ballot measures in navigation.
- Motion is allowed only with controls: the hero film has a visible Pause/Play button and pauses off screen; marquees and tickers pause on hover, focus and with their own button; everything is still under reduced motion. Keep the duplicate loop copy `inert` and `aria-hidden`.
- Preserve “See official results”. Exclude live vote counts, ratings, flip projections and election percentages or margins. Winners and result headlines sit behind the `display` flag in `data/ky-2026-general-winners.json` (on since Nov 28, 2026, with owner approval); show only “Won”. AI agree/differ lines in Compare appear only when `/api/compare` returns validated claims.
- Plain words: full party names, “$12.5 million”, FEC, PAC and SOS spelled out on first use, about a 6th-grade reading level. Compare shows full sentences, stacked on phones. Sources sit under a “Sources” toggle or a source line inside the box they cover. Hide Endorsements and News when a candidate has none. Outside links use `ExtLink`. Keep map labels inside districts, path-shaped focus and ordered keyboard access.
- Meet WCAG 2.2 AA, keep visible focus and 44px controls, and check reflow down to 320px. Run axe on changed public views (0 violations) and respect reduced motion.
- Preserve cached performance, server components and security headers. Use next/font for self-hosted type. Avoid new client libraries, icon packs and external CSS or font requests.
- Keep design changes out of `.github/`, `infra/`, `amplify.yml`, authentication, API routes and ingestion. Preserve test meaning and identify intentional presentation-expectation changes.

## News rights and local offices

- News shows headline, link, source and lean label only. Never copy article text, and never send news to the AI Tool, `/api/chat`, `/api/compare` or ingestion. Outlet rights and lean ratings live in `src/lib/news/sources.ts` (`data/state-news-sources.json`); only outlets whose terms allow headlines get a feed. Kentucky Center for Economic Policy is link-only. Keep the three liberal / three conservative balance visible on `/news`.
- Local office types come from `src/lib/local/offices.ts` (`data/local-offices-by-state.json`). They are office types, not candidates: “Who is running” and official county clerk ballots stay Coming next until we have real records. Client components import `countySlug` from `src/lib/local/slug.ts` so the JSON stays on the server.

## Multi-state readiness

- Kentucky is the only enabled state. Do not add other states’ candidate data. `/states`, uncovered state pages and the other states on the homepage map show district outlines only, with no candidate data. The U.S. map uses real state outlines (`UsGeoMap`), never tiles.
- State facts (district count, time zones, election day, results and filing links, map files) live in `src/lib/states.ts`. Read them from `stateConfig()` instead of writing new Kentucky constants. County and district shapes come from `stateMap()` in `src/lib/geo/state-maps.ts`.
- New race ids follow `{cycle}-senate-{ST}` and `{cycle}-house-{ST}-{DD}`, with `00` for at-large seats.
- Public URLs stay unprefixed (`/races/2026-senate-KY`, `/states/ky`). A data pipeline change needs its own plan; the phased plan is in `docs/us-ready-plan.md`.
