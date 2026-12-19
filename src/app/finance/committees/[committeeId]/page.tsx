import { PageShell } from "@/components/page/PageShell";
import { SourceFooter } from "@/components/page/SourceFooter";
import { pageMeta } from "@/lib/core/meta";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ReportButton } from "@/components/tv/client/Report";
import { SectionHead } from "@/components/ui/Guide";
import { ExtLink } from "@/components/tv/ExtLink";
import { MoneyView, dollars } from "@/components/tv/MoneyView";
import { allPeople, personView } from "@/lib/tv/people";
import { campaignCommittee, committeeOwner, pacFor, pacs } from "@/lib/tv/money";
import { stateConfig } from "@/lib/states";

export const revalidate = 3600;
export const runtime = "nodejs";

type PageProps = { params: Promise<{ committeeId: string }> };

function ownerOf(committeeId: string) {
  const fecId = committeeOwner(committeeId);
  if (!fecId) return null;
  const person = allPeople().find((row) => row.id === fecId || row.funding?.candidateId === fecId);
  const view = person ? personView(person.id) : null;
  return view?.funding ? { ...view, funding: view.funding } : null;
}

export function generateStaticParams() {
  const campaign = allPeople().flatMap((person) => {
    const committee = person.funding ? campaignCommittee(person) : null;
    return committee ? [committee.committeeId] : [];
  });
  return [...new Set([...campaign, ...pacs().map((pac) => pac.committeeId)])].map((committeeId) => ({ committeeId }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const committeeId = (await params).committeeId.trim().toUpperCase();
  const owner = ownerOf(committeeId);
  if (owner) return pageMeta({ path: `/finance/candidates/${owner.id}`, title: `Who gives to ${owner.name}` });
  const pac = pacFor(committeeId);
  return pac ? pageMeta({ path: `/finance/committees/${committeeId}`, title: pac.name }) : { title: "Committee not found" };
}

function periodWords(start: string, end: string): string {
  const fmt = (value: string) => {
    const [y, m, d] = value.split("-").map(Number);
    return { label: `${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][m - 1]} ${d}`, y };
  };
  const a = fmt(start);
  const b = fmt(end);
  return a.y === b.y ? `${a.label} to ${b.label}, ${b.y}` : `${a.label}, ${a.y} to ${b.label}, ${b.y}`;
}

export default async function CommitteePage({ params }: PageProps) {
  const committeeId = (await params).committeeId.trim().toUpperCase();
  const owner = ownerOf(committeeId);
  if (owner) return <MoneyView person={owner} />;
  const pac = pacFor(committeeId);
  if (!pac) notFound();

  return (
    <PageShell nested
      crumbs={[{ href: "/", label: "Home" }, { href: "/finance", label: "Finances" }, { label: pac.name }]}
      title={pac.name}
    >
      <p className="lede text-[18px] text-(--text-muted) mt-[12px] max-w-[62ch] [@media(max-width:760px)]:text-[18px] [@media(max-width:760px)]:[body:has(.chead)_&]:text-[16px] [@media(max-width:760px)]:[body:has(.chead)_&]:[margin-block:4px_8px] [@media(min-width:761px)]:text-[18px] [&.sm]:text-[16px] [&.sm]:mt-0 [&.sm]:mb-[16px]">
        A political action committee (PAC). It gave <b className="num tabular-nums">{dollars(pac.total)}</b> to {stateConfig().name} campaigns.
      </p>

      <section className="sec [@media(max-width:760px)]:mt-[48px] [margin-top:var(--sec-gap)] [&_.sec-head_+_.sec]:mt-[32px] [&_.sec_+_.sec]:mt-[56px] [@media(max-width:760px)]:[&_.sec-head_+_.sec]:mt-[24px] [@media(max-width:760px)]:[&_.sec_+_.sec]:mt-[40px] [@media(max-width:760px)]:[body:has(.phead)_&]:mt-[24px]" aria-labelledby="h-g">
        <SectionHead id="h-g" title="Who it gave to" />
        <ul className="glist [list-style:none] p-0 [margin:12px_0_0] [border-top:1px_solid_var(--line)] [&_li]:flex [&_li]:justify-between [&_li]:items-start [&_li]:gap-[16px] [&_li]:[padding:12px_0] [&_li]:[border-bottom:1px_solid_var(--line)] [&_.gn]:flex [&_.gn]:flex-col [&_.gn]:gap-[2px] [&_.gn]:min-w-0 [&_.gn]:[overflow-wrap:anywhere] [&_.gn_a]:min-h-[44px] [&_.gn_a]:inline-flex [&_.gn_a]:items-center [&_.gn_.muted]:text-[16px] [&_>_li_>_b]:flex-none [&_>_li_>_b]:whitespace-nowrap [&_>_li_>_b]:pt-[10px] [&_li]:max-w-[none]">
          {pac.gifts.map((gift, index) => {
            const person = allPeople().find((row) => row.id === gift.candidateId || row.funding?.candidateId === gift.candidateId);
            const race = person ? personView(person.id)?.race : null;
            return (
              <li key={`${gift.candidateId}-${index}`}>
                <span className="gn">
                  {person ? <Link href={`/candidates/${person.id}`}>{person.name}</Link> : gift.candidateId}
                  <span className="muted text-(--ink-2)">
                    {race ? `${race.title}. ` : null}
                    {periodWords(gift.start, gift.end)}
                  </span>
                </span>
                <b className="num tabular-nums">{dollars(gift.total)}</b>
              </li>
            );
          })}
        </ul>
        <SourceFooter summary="Sources">
          <ul className="srcl-list [&_a]:min-h-[44px] [&_a]:inline-flex [&_a]:items-center [&_a]:gap-[6px] [list-style:none] p-[0] [margin:4px_0_0] grid gap-[0]">
            <li>
              <ExtLink className="xl [&_.ic.xs]:w-[14px] [&_.ic.xs]:h-[14px] [&_.ic.xs]:ml-[4px] [&_.ic.xs]:[vertical-align:-2px] [&_.ic.xs]:flex-none" href={`https://www.fec.gov/data/committee/${pac.committeeId}/`} icon>
                FEC committee page
              </ExtLink>
            </li>
            {pac.gifts.map((gift, index) => (
              <li key={`${gift.sourceUrl}-${index}`}>
                <ExtLink className="xl [&_.ic.xs]:w-[14px] [&_.ic.xs]:h-[14px] [&_.ic.xs]:ml-[4px] [&_.ic.xs]:[vertical-align:-2px] [&_.ic.xs]:flex-none" href={gift.sourceUrl} icon>
                  FEC filing, {periodWords(gift.start, gift.end)}
                </ExtLink>
              </li>
            ))}
          </ul>
        </SourceFooter>
      </section>
      <p className="page-f [&_a]:min-h-[44px] [&_a]:inline-flex [&_a]:items-center flex flex-wrap [gap:8px_24px] items-center mt-[48px] pt-[24px] [border-top:1px_solid_var(--line)]">
        <ReportButton />
      </p>
    </PageShell>
  );
}
