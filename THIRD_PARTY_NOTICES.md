# Third-party notices

THE VOTE's own code and design are not derived from the projects below. No source files were copied. They are listed because their published patterns informed the 2026 design pass.

## Patterns referenced

| Project | License | Used for |
| --- | --- | --- |
| [Motion-Primitives](https://github.com/ibelick/motion-primitives) | MIT | Disclosure and sliding tab indicator pattern, rebuilt as CSS with native `<details>` |
| [Animata](https://github.com/codse/animata) | MIT | Static loading skeleton pattern |
| [Cult UI](https://github.com/nolly-studio/cult-ui) | MIT | Direction-aware tab indicator pattern (the site's segmented control already follows it) |
| [react-components-for-claude-code](https://github.com/davekrugman/react-components-for-claude-code) | None published | Used only as an index of the libraries above. Nothing copied. |
| [GOV.UK Design System](https://design-system.service.gov.uk/) summary list | MIT | Fact rows on a profile. Rebuilt with a description list. Nothing copied. |
| [U.S. Web Design System](https://designsystem.digital.gov/) summary box | Public domain | “What to know” box. Rebuilt in this project's CSS. Nothing copied. |

## Homepage film

The homepage film is a muted montage of six Pexels clips. Each row is one source. Credits are on the Sources page.

| Clip | Source | License |
| --- | --- | --- |
| Illuminated U.S. Capitol Dome at Night | [Pexels video 35120907](https://www.pexels.com/video/35120907/) | [Pexels License](https://www.pexels.com/license/) |
| Night Aerial of the Illuminated U.S. Capitol Avenue | [Pexels video 34289504](https://www.pexels.com/video/34289504/) | [Pexels License](https://www.pexels.com/license/) |
| American Flags at the Washington Monument | [Pexels video 32225676](https://www.pexels.com/video/32225676/) | [Pexels License](https://www.pexels.com/license/) |
| U.S. City Skyline at Night with Red and White Lights | [Pexels video 37165566](https://www.pexels.com/video/37165566/) | [Pexels License](https://www.pexels.com/license/) |
| Sunrise over the United States Capitol | [Pexels video 6133588](https://www.pexels.com/video/6133588/) | [Pexels License](https://www.pexels.com/license/) |
| Dark Waterfront Skyline at Night | [Pexels video 27635320](https://www.pexels.com/video/27635320/) | [Pexels License](https://www.pexels.com/license/) |

## Checklists

- “20 UI tricks to fix AI slop” by Murphmaxxing, based on [unslop](https://github.com/heydamir/unslop) by Damir Sokolovsky, licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Used as an audit checklist.
- [taste-skill](https://github.com/Leonxlnx/taste-skill), MIT. Used as an audit checklist.

## Local government data

The local government directory (`data/local-governments/`) is built from Luke Wyatt's research workbook, which compiles these public sources. Details and dates are in `docs/local-governments.md`.

| Source | License | Used for |
| --- | --- | --- |
| [U.S. Census Bureau, 2026 Government Units Listing](https://www.census.gov/data/datasets/2026/econ/gus/public-use-files.html) and [2026 Gazetteer files](https://www.census.gov/geographies/reference-files/time-series/geo/gazetteer-files.2026.html) | Public domain (U.S. Government work) | Every government and school-system record, county names and GEOIDs, websites, activity |
| [WhoGoverns](https://whogoverns.org/data) | CC0 1.0 | County board office titles and seats, governing-body labels |
| [CivicPatch open-data](https://github.com/CivicPatch/open-data/tree/e46d650/data) | CC0-1.0 | Local council office titles and source links |

## Governors data

`data/us-governors.json` lists the 50 sitting state governors (name, party, term dates). Details, checks and the as-of date are in `docs/governors.md`.

| Source | License | Used for |
| --- | --- | --- |
| [National Governors Association, current governors](https://www.nga.org/governors/) | No license published. Only facts are stored (a name, a party, term dates); no NGA text, biography or image is copied, and every row links its NGA page. | Name, party and every term's dates |
| Each governor's official state web page | Public information of a state government | Check that the page names the governor |
| [Wikipedia, List of current United States governors](https://en.wikipedia.org/wiki/List_of_current_United_States_governors) | CC BY-SA 4.0. Only facts (a name, a party, the year a term ends) are read; no text is copied. | Cross-check of name and party; the year each term is scheduled to end |
