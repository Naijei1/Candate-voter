import { TextLink } from "@/components/ui";
import { PageShell } from "@/components/layout";
import { pageMeta, stateConfig } from "@/lib/model";
import { ExtLink } from "@/components/tv/ExtLink";
import copy from "../../data/copy.json";
function legalPage(slug: "privacy" | "accessibility" | "terms", content?: React.ReactNode) {
  const title = slug[0].toUpperCase() + slug.slice(1);
  const body = copy[slug];
  function View() {
    return <PageShell nested className="prose" crumbs={[{ label: title }]} title={title}>
      {typeof body === "string" ? <p>{body}</p> : <ul className="flex flex-col gap-2 mb-6">{body.map(line =>
        typeof line === "string" ? <li key={line}>{line}</li> :
          <li key={line.url}><span>{line.msg}<ExtLink href={line.url} className="flex min-h-11 w-fit items-center">{line.label}</ExtLink></span></li>
      )}</ul>}
      {content}
    </PageShell>;
  }
  return { title, View };
}
const pages = {
  privacy: legalPage("privacy", <>
  <h2 className="sec-t">Contact</h2> <p>See <TextLink href="/contact">Contact</TextLink> for questions.</p>
</>),
  terms: legalPage("terms", <>
  <p>Check official results with the <ExtLink href={stateConfig().results.official.href}>{stateConfig().results.sourceName}</ExtLink>.</p> <p>See the <TextLink href="/privacy">privacy policy</TextLink>.</p>
      <p><TextLink href="/contact">Contact</TextLink> · <TextLink href="/contact#corrections">Corrections</TextLink></p>
</>),
  accessibility: legalPage("accessibility"),
};
export function guidePage(slug: keyof typeof pages) { const { title, View } = pages[slug]; return { metadata: pageMeta({ title, path: `/${slug}` }), View }; }
