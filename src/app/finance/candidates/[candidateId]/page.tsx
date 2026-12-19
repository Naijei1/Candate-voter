import { pageMeta } from "@/lib/model"; import { recordPage } from "@/app/recordPage"; import { MoneyView } from "@/components/tv/money";
import { allPeople, personView } from "@/lib/view";
export const revalidate = 3600;
function fundedPerson(id: string) {
  const person = personView(id);
  return person?.funding ? { ...person, funding: person.funding } : null;
}
const { generateStaticParams, generateMetadata, Page } = recordPage("candidateId",
  () => allPeople().filter(person => person.funding).map(person => person.id), fundedPerson, "Campaign money",
  person => pageMeta({ path: `/finance/candidates/${person.id}`, title: `Who gives to ${person.name}`, description: `Who gives to ${person.name}’s campaign, from Federal Election Commission reports.`, }),
  person => <MoneyView person={person} />);
export { generateStaticParams, generateMetadata, Page as default };
