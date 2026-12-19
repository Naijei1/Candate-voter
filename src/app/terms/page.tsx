import { TextLink } from "@/components/ui"; import { PageShell } from "@/components/layout"; import { pageMeta } from "@/lib/model"; import { ExtLink } from "@/components/tv/ExtLink";
import { stateConfig } from "@/lib/model";
export const metadata = pageMeta({ title: "Terms", path: "/terms" });
export default function TermsPage() { const state = stateConfig(); return (<PageShell nested className="prose" crumbs={[{ href: "/", label: "Home" }, { label: "Terms" }]} title="Terms" > <p>THE VOTE uses public sources linked on each page and does not endorse candidates.</p>
      <p>Check official results with the <ExtLink href={state.results.official.href}>{state.results.sourceName}</ExtLink>.</p> <p>See the <TextLink href="/privacy">privacy policy</TextLink>.</p>
      <p><TextLink href="/contact">Contact</TextLink> · <TextLink href="/contact#corrections">Corrections</TextLink></p></PageShell>); }
