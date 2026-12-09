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

The homepage film is a muted montage of short excerpts. Each row is one source. Credits required by the license are in the author column and on the Sources page.

| Clip | Source | License |
| --- | --- | --- |
| Night aerial, Las Vegas | [Downtown Vegas Night Drone video](https://commons.wikimedia.org/wiki/File:Downtown_Vegas_Night_Drone_video_by_Don_Ramey_Logan.webm) by Don Ramey Logan | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Credit Don Ramey Logan. |
| Times Square at night | [TimesSquare-NewYork-may25-2017](https://commons.wikimedia.org/wiki/File:TimesSquare-NewYork-may25-2017.webm) by Nesnad | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). The adapted excerpt stays CC BY-SA 4.0. Credit Nesnad. |
| Voters at the door, and a voting machine | [Tuesday in November](https://archive.org/details/Tuesdayi1945) (1945), U.S. Office of War Information | Public domain. Archive license mark: http://creativecommons.org/licenses/publicdomain/ |
| Flag raising | [Raising the Flag on Iwo Jima](https://commons.wikimedia.org/wiki/File:Raising_the_Flag_on_Iwo_Jima.ogv), from the public-domain newsreel [1945-03-19 Carriers Hit Tokyo](https://archive.org/details/1945-03-19_Carriers_Hit_Tokyo) | Public domain. |
| President Eisenhower speaking | [President Eisenhower's Second Inauguration](https://commons.wikimedia.org/wiki/File:President_Eisenhower%27s_Second_Inauguration.webm), U.S. Information Service | Public domain, [PD-USGov-USIA](https://commons.wikimedia.org/wiki/Template:PD-USGov-USIA). |
| President Obama speaking | [Address Before a Joint Session of Congress, February 24, 2009](https://commons.wikimedia.org/wiki/File:Address_Before_a_Joint_Session_of_Congress_(February_24,_2009)_-_Barack_Obama_(WhiteHouse.gov).ogv), White House | Public domain, [PD-USGov-POTUS](https://commons.wikimedia.org/wiki/Template:PD-USGov-POTUS). |
| Airman, voting assistance | [Ramstein Voting Assistance Spot](https://commons.wikimedia.org/wiki/File:Ramstein_Voting_Assistance_Spot_(1012717).webm), Airman 1st Class Reese Page, U.S. Air Force. DVIDS [1012717](https://www.dvidshub.net/video/1012717) | Public domain, [PD-USGov-Military-Air Force](https://commons.wikimedia.org/wiki/Template:PD-USGov-Military-Air_Force). |
| President Johnson speaking | [Remarks on the Signing of the Voting Rights Act, August 6, 1965](https://commons.wikimedia.org/wiki/File:Remarks_on_the_Signing_of_the_Voting_Rights_Act_(August_6,_1965)_Lyndon_Baines_Johnson.ogv) | Public domain, [PD-USGov](https://commons.wikimedia.org/wiki/Template:PD-USGov). |
| President Reagan speaking | [The 50th Presidential Inauguration Ceremony](https://commons.wikimedia.org/wiki/File:The_50th_Presidential_Inauguration_Ceremony.webm), Joint Congressional Committee on Inaugural Ceremonies | Public domain, [PD-USGov-Congress](https://commons.wikimedia.org/wiki/Template:PD-USGov-Congress). |

Presidents in the film: Eisenhower and Reagan, then Obama and Johnson. The shots are official addresses and ceremonies.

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
