import { ExtLink } from "@/components/tv/ExtLink"; import { PageShell } from "@/components/page/PageShell"; import { pageMeta, httpsUrl } from "@/lib/core/index";
import { CorrectionForm } from "@/components/ui/CorrectionForm"; import { CopyText } from "@/components/ui/CopyText"; import { loadSiteCopy } from "@/lib/content/index";
export const metadata = pageMeta({ title: "Contact", path: "/contact" });
export const dynamic = "force-dynamic";
export default async function ContactPage({ searchParams }: { searchParams: Promise<{ source?: string; race?: string; candidate?: string }> }) { const query = await searchParams; const source = typeof query.source === "string" && query.source.length <= 500 ? httpsUrl(query.source) : null;
  const copy = await loadSiteCopy(); return (<PageShell nested as="article" className="prose" crumbs={[{ href: "/", label: "Home" }, { label: "Contact" }]} title="Contact" > {copy.contactMethod ? <CopyText text={copy.contactMethod} /> : null} <h2 className="sec-t" id="corrections">Corrections</h2>
      {copy.correctionsPolicy ? <CopyText text={copy.correctionsPolicy} /> : null} {source ? (<p><ExtLink href={source}>Record you’re reporting</ExtLink></p>) : null} <CorrectionForm source={source} raceId={typeof query.race === "string" ? query.race : undefined} candidateId={typeof query.candidate === "string" ? query.candidate : undefined} /></PageShell>); }
