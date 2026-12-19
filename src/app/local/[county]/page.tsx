import { pageMeta, countySlug, stateConfig } from "@/lib/model"; import { cache } from "react"; import { recordPage } from "@/app/recordPage"; import { stateMap } from "@/lib/geo";
import { CountyGuide } from "./CountyGuide";
export const revalidate = 3600;
const countyFor = cache((slug: string) => { return stateMap().counties.find((county) => countySlug(county.name) === slug) ?? null; });
const { generateStaticParams, generateMetadata, Page } = recordPage("county",
  () => stateMap().counties.map(county => countySlug(county.name)), countyFor, "County not found",
  county => pageMeta({ title: `${county.name} County, ${stateConfig().name}: local races`, path: `/local/${countySlug(county.name)}`, description: `The local offices ${county.name} County voters elect, the county clerk’s website and the federal races on this county’s ballot.`, }),
  county => <CountyGuide county={county} />);
export { generateStaticParams, generateMetadata, Page as default };
