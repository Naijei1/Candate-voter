import { PageShell, SourceFooter } from "@/components/layout"; import { TextLink } from "@/components/ui"; import { pageMeta, stateConfig } from "@/lib/model"; import type { Metadata } from "next";
import { notFound } from "next/navigation"; import { ReportButton } from "@/components/tv/client/Report"; import { SectionHead } from "@/components/blocks"; import { SourceText } from "@/components/tv/SourceText";
import { MoneyView, dollars } from "@/components/tv/money"; import { allPeople, personView, campaignCommittee, committeeOwner, pacFor, pacs } from "@/lib/view";

export const revalidate = 3600;
type PageProps = { params: Promise<{ committeeId: string }> };
function ownerOf(committeeId: string) { const fecId = committeeOwner(committeeId); if (!fecId) return null; const person = allPeople().find((row) => row.id === fecId || row.funding?.candidateId === fecId); const view = person ? personView(person.id) : null;
  return view?.funding ? { ...view, funding: view.funding } : null; }
export function generateStaticParams() { const campaign = allPeople().flatMap((person) => { const committee = person.funding ? campaignCommittee(person) : null; return committee ? [committee.committeeId] : []; });
  return [...new Set([...campaign, ...pacs().map((pac) => pac.committeeId)])].map((committeeId) => ({ committeeId })); }
export async function generateMetadata({ params }: PageProps): Promise<Metadata> { const committeeId = (await params).committeeId.trim().toUpperCase(); const owner = ownerOf(committeeId); if (owner) return pageMeta({ path: `/finance/candidates/${owner.id}`, title: `Who gives to ${owner.name}` });
  const pac = pacFor(committeeId); return pac ? pageMeta({ path: `/finance/committees/${committeeId}`, title: pac.name }) : { title: "Committee not found" }; }
function periodWords(start: string, end: string): string { const fmt = (value: string) => { const [y, m, d] = value.split("-").map(Number); return { label: `${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][m - 1]} ${d}`, y }; }; const a = fmt(start); const b = fmt(end);
  return a.y === b.y ? `${a.label} to ${b.label}, ${b.y}` : `${a.label}, ${a.y} to ${b.label}, ${b.y}`; }
export default async function CommitteePage({ params }: PageProps) { const committeeId = (await params).committeeId.trim().toUpperCase(); const owner = ownerOf(committeeId); if (owner) return <MoneyView person={owner} />; const pac = pacFor(committeeId); if (!pac) notFound();
  return (<PageShell nested crumbs={[{ href: "/finance", label: "Finances" }, { label: pac.name }]} title={pac.name} >
      <p className="lede">A political action committee (PAC). It gave <b className="num tabular-nums">{dollars(pac.total)}</b> to {stateConfig().name} campaigns.</p> <section className="sec" aria-labelledby="h-g"> <SectionHead id="h-g" title="Who it gave to" /> <ul className="p-0 my-4">
          {pac.gifts.map((gift, index) => { const person = allPeople().find((row) => row.id === gift.candidateId || row.funding?.candidateId === gift.candidateId); const race = person ? personView(person.id)?.race : null; return (<li key={`${gift.candidateId}-${index}`} className="grid grid-cols-[minmax(0,1fr)_auto] gap-4 items-start py-3 border-b border-line">
                <span>{person ? <TextLink href={`/candidates/${person.id}`}>{person.name}</TextLink> : gift.candidateId}<span className="muted">{race ? `${race.title}. ` : null}{periodWords(gift.start, gift.end)}</span></span> <b className="num tabular-nums whitespace-nowrap">{dollars(gift.total)}</b></li>); })} </ul>
        <SourceFooter summary="Sources"> <ul className="my-4 grid"> <li><SourceText href={`https://www.fec.gov/data/committee/${pac.committeeId}/`}>FEC committee page</SourceText></li>
            {pac.gifts.map((gift, index) => (<li key={`${gift.sourceUrl}-${index}`}><SourceText href={gift.sourceUrl}>FEC filing, {periodWords(gift.start, gift.end)}</SourceText></li>))}</ul></SourceFooter> </section> <p className="page-f"><ReportButton /></p></PageShell>); }
