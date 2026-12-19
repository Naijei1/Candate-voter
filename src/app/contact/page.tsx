import { PageShell } from "@/components/page/PageShell";
import { pageMeta } from "@/lib/core/meta";
import { CorrectionForm } from "@/components/ui/CorrectionForm";
import { httpsUrl } from "@/lib/format";
import { CopyText } from "@/components/ui/CopyText";
import { loadSiteCopy } from "@/lib/content/store";

export const metadata = pageMeta({ title: "Contact", path: "/contact" });
export const dynamic = "force-dynamic";

export default async function ContactPage({ searchParams }: { searchParams: Promise<{ source?: string; candidate?: string }> }) {
  const query = await searchParams;
  const source = typeof query.source === "string" && query.source.length <= 500 ? httpsUrl(query.source) : null;
  const copy = await loadSiteCopy();
  return (
    <PageShell nested as="article" className="prose"
      crumbs={[{ href: "/", label: "Home" }, { label: "Contact" }]}
      title="Contact"
    >
      {copy.contactMethod ? <CopyText text={copy.contactMethod} /> : null}
      <h2 className="sec-t [font:700_var(--fs-3)/1.2_var(--serif)] tracking-[-.01em]" id="corrections">Corrections</h2>
      {copy.correctionsPolicy ? <CopyText text={copy.correctionsPolicy} /> : null}
      {source ? (
        <p><a href={source}>Record you’re reporting</a></p>
      ) : null}
      <CorrectionForm source={source} candidateId={typeof query.candidate === "string" ? query.candidate : undefined} />
    </PageShell>
  );
}
