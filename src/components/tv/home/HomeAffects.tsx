import Link from "next/link";
import { stateConfig } from "@/lib/states";
import { alertExamples, zipRaceIndex } from "@/lib/tv/home";
import { ZipFinder } from "../client/home/Locate";
import { Icon } from "@/components/ui/Icon";

export function HomeAffects({ headingLevel = 2 }: { headingLevel?: 1 | 2 }) {
  const state = stateConfig();
  const examples = alertExamples();
  const Heading = headingLevel === 1 ? "h1" : "h2";
  return (
    <section className="hs [@media(max-width:760px)]:[padding:var(--sec-gap)_0] [&_+_.hs]:[border-top:0] [&:nth-of-type(odd)]:[background:none] hs-aff relative py-[96px]" id="affects" aria-labelledby="h-affects">
      <div className="wrap [@media(max-width:760px)]:[padding-inline:16px] [margin:0_auto] [max-width:calc(var(--content)_+_2_*_var(--gutter))] [padding-inline:var(--gutter)] [&.page-top]:[padding-top:var(--page-top)] [&.page-top_>_h1:first-child]:mt-0 [&.page-top_>_.crumbs_+_h1]:mt-0 aff-g [@media(max-width:1100px)]:grid-cols-[1fr] [@media(max-width:1100px)]:gap-[40px] grid grid-cols-[minmax(0,_1fr)_minmax(0,_1fr)] gap-[56px] [align-items:start]">
        <div className="aff-l [&_.sl-h]:max-w-[none]">
          <Heading id="h-affects" className="sl-h max-w-[none] [font:700_clamp(28px,_4.2vw,_48px)/1.08_var(--serif)] tracking-[-.015em] text-(--text) max-w-[24ch]">
            What affects you
          </Heading>
          <p className="sl-p text-(--text-muted) text-[18px] mt-[12px] max-w-[62ch]">Enter your ZIP code to see the races on your ballot, or follow a race to get its filings and results by email.</p>
          <ZipFinder cycle={state.cycle} races={zipRaceIndex(state)} id="aff-zip" />
          <p className="aff-alt [&_a]:min-h-[44px] [&_a]:inline-flex [&_a]:items-center mt-[16px] text-(--text-muted) flex flex-wrap items-center [gap:4px_12px]">
            <Link href="/ballot">Or pick your county</Link>
          </p>
        </div>
        <div className="aff-r">
          <p className="[font:700_14px/1_var(--sans)] tracking-[0] text-(--text-subtle) mb-[14px]">Alerts</p>
          <ul className="alerts grid gap-[14px]" role="list">
            {examples.map((row) => (
              <li key={row.kind} className="al [padding:16px_18px] rounded-[12px] [background:var(--surface)] [border:1px_solid_var(--border)] [box-shadow:var(--shadow)] [&.live]:[background:var(--surface)] [&.live]:text-(--text) [&.live_.al-m]:text-(--text-muted) [&:nth-child(2)]:ml-0 [&:nth-child(3)]:ml-0 [@media(max-width:760px)]:[&:nth-child(2)]:ml-0 [@media(max-width:760px)]:[&:nth-child(3)]:ml-0 text-(--text) [border-color:transparent] [&.live]:[border-color:transparent] [&.live_.al-t_a]:text-(--link) [&_.al-m]:text-(--text-muted) live">
                <p className="flex flex-wrap items-center gap-[8px] [font:700_14px/1.2_var(--sans)] tracking-[0]">
                  <Icon name="bell" size="xs" />
                  {row.kind}
                </p>
                <p className="al-t mt-[8px] text-[16px]">
                  <Link href={row.href}>{row.text}</Link>
                </p>
                <p className="al-m mt-[6px] text-[14px] text-(--text-muted)">Sample email alert{row.date ? ` · report filed ${row.date}` : ""}</p>
              </li>
            ))}
            <li className="al [padding:16px_18px] rounded-[12px] [background:var(--surface)] [border:1px_solid_var(--border)] [box-shadow:var(--shadow)] [&.live]:[background:var(--surface)] [&.live]:text-(--text) [&.live_.al-m]:text-(--text-muted) [&:nth-child(2)]:ml-0 [&:nth-child(3)]:ml-0 [@media(max-width:760px)]:[&:nth-child(2)]:ml-0 [@media(max-width:760px)]:[&:nth-child(3)]:ml-0 text-(--text) [border-color:transparent] [&.live]:[border-color:transparent] [&.live_.al-t_a]:text-(--link) [&_.al-m]:text-(--text-muted)">
              <p className="flex flex-wrap items-center gap-[8px] [font:700_14px/1.2_var(--sans)] tracking-[0]">
                <Icon name="building" size="xs" />
                New candidate filing · Certified results
              </p>
              <p className="al-t mt-[8px] text-[16px]">Follow a race or candidate to get these by email.</p>
              <p className="al-m mt-[6px] text-[14px] text-(--text-muted)">
                <Link href="/account">My watchlist</Link>
              </p>
            </li>
            <li className="al [padding:16px_18px] rounded-[12px] [background:var(--surface)] [border:1px_solid_var(--border)] [box-shadow:var(--shadow)] [&.live]:[background:var(--surface)] [&.live]:text-(--text) [&.live_.al-m]:text-(--text-muted) [&:nth-child(2)]:ml-0 [&:nth-child(3)]:ml-0 [@media(max-width:760px)]:[&:nth-child(2)]:ml-0 [@media(max-width:760px)]:[&:nth-child(3)]:ml-0 text-(--text) [border-color:transparent] [&.live]:[border-color:transparent] [&.live_.al-t_a]:text-(--link) [&_.al-m]:text-(--text-muted) soon-al">
              <p className="flex flex-wrap items-center gap-[8px] [font:700_14px/1.2_var(--sans)] tracking-[0]">
                <Icon name="flag" size="xs" />
                Bills and laws
                <span className="al-tag [&.soon]:text-(--accent-t) [&.soon]:mr-0 [&.soon]:[background:rgb(47_99_216_/_22%)] [&.soon]:[border-color:rgb(143_178_255_/_50%)] ml-auto [padding:3px_8px] rounded-[4px] text-[14px] tracking-[.08em] soon inline-flex items-center min-h-[24px] [padding:0_10px] mr-[6px] rounded-[999px] [font:700_14px/1_var(--sans)] tracking-normal text-(--accent-t) [border:1px_solid_rgb(126_154_227_/_55%)] [vertical-align:2px] [border-color:rgb(143_178_255_/_50%)] [background:rgb(47_99_216_/_22%)]">Coming next</span>
              </p>
              <p className="al-t mt-[8px] text-[16px]">When a bill passes in Frankfort or Washington, we will say how it may affect your ZIP code, and say so when it will not. Find My Statutes comes with it.</p>
              <p className="al-m mt-[6px] text-[14px] text-(--text-muted)">No bill alerts have been sent yet.</p>
            </li>
          </ul>
        </div>
      </div>
    </section>
  );
}
