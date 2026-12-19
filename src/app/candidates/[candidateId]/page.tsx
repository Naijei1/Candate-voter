import { pageMeta } from "@/lib/model"; import { loadPerson, allPeople } from "@/lib/view"; import { recordPage } from "@/app/recordPage";
import { CandidateProfile } from "./CandidateProfile";
export const revalidate = 3600;
const { generateStaticParams, generateMetadata, Page } = recordPage("candidateId",
  () => allPeople().map(person => person.id), loadPerson, "Candidate not found",
  person => pageMeta({ title: person.name, path: `/candidates/${encodeURIComponent(person.id)}`, description: `${person.name}, ${person.role} for ${person.race.title}: verified facts, statements and campaign money, each with its source.`, }),
  person => <CandidateProfile person={person} />);
export { generateStaticParams, generateMetadata, Page as default };
