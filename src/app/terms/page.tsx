import { PageShell } from "@/components/page/PageShell";
import { pageMeta } from "@/lib/core/meta";
import Link from "next/link";
import { ExtLink } from "@/components/tv/ExtLink";
import { stateConfig } from "@/lib/states";

export const metadata = pageMeta({ title: "Terms", path: "/terms" });

export default function TermsPage() {
  const state = stateConfig();
  return (
    <PageShell nested className="prose"
      crumbs={[{ href: "/", label: "Home" }, { label: "Terms" }]}
      title="Terms"
    >
      <p>THE VOTE uses public sources linked on each page and does not endorse candidates.</p>
      <p>Check official results with the <ExtLink href={state.results.official.href}>{state.results.sourceName}</ExtLink>.</p>
      <p>See the <Link href="/privacy">privacy policy</Link>.</p>
      <p><Link href="/contact">Contact</Link> · <Link href="/contact#corrections">Corrections</Link></p>
    </PageShell>
  );
}
