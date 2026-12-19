import { ExtLink } from "@/components/tv/ExtLink"; import { PageShell } from "@/components/layout"; import { pageMeta, httpsUrl } from "@/lib/model";
import { CorrectionForm } from "@/components/ui";
export const metadata = pageMeta({ title: "Contact", path: "/contact" });
export const dynamic = "force-dynamic";
export default async function ContactPage({ searchParams }: { searchParams: Promise<{ source?: string; race?: string; candidate?: string }> }) { const query = await searchParams; const source = typeof query.source === "string" && query.source.length <= 500 ? httpsUrl(query.source) : null;
  return (<PageShell nested as="article" className="prose" crumbs={[{ href: "/", label: "Home" }, { label: "Contact" }]} title="Contact" >  <h2 className="sec-t" id="corrections">Corrections</h2>
       {source ? (<p><ExtLink href={source}>Record you’re reporting</ExtLink></p>) : null} <CorrectionForm source={source} raceId={typeof query.race === "string" ? query.race : undefined} candidateId={typeof query.candidate === "string" ? query.candidate : undefined} /></PageShell>); }
