import { buildMetadata } from "@/lib/seo";
import Link from "next/link";
import { Crumbs } from "@/components/ui/Guide";
import { ExtLink } from "@/components/tv/ExtLink";
import { stateConfig } from "@/lib/states";

export const metadata = buildMetadata("Terms", "/terms");

export default function TermsPage() {
  const state = stateConfig();
  return (
    <div className="wrap prose">
      <Crumbs items={[{ href: "/", label: "Home" }, { label: "Terms" }]} />
      <h1 className="t-h1 pt">Terms</h1>
      <p>THE VOTE uses public sources linked on each page and does not endorse candidates.</p>
      <p>Check official results with the <ExtLink href={state.results.official.href}>{state.results.sourceName}</ExtLink>.</p>
      <p>See the <Link href="/privacy">privacy policy</Link>.</p>
      <p><Link href="/contact">Contact</Link> · <Link href="/contact#corrections">Corrections</Link></p>
    </div>
  );
}
