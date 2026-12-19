import { TextLink } from "@/components/ui/TextLink";
import { stateConfig } from "@/lib/states";
import { alertExamples, zipRaceIndex } from "@/lib/tv/home";
import { ZipFinder } from "../client/home/Locate";
import { Icon } from "@/components/ui/Icon";

export function HomeAffects({ headingLevel = 2 }: { headingLevel?: 1 | 2 }) {
  const state = stateConfig();
  const examples = alertExamples();
  const Heading = headingLevel === 1 ? "h1" : "h2";
  return (
    <section className="hs hs-aff relative py-[96px]" id="affects" aria-labelledby="h-affects">
      <div className="wrap [margin:0_auto] [max-width:calc(var(--content)_+_2_*_var(--gutter))] [padding-inline:var(--gutter)] aff-g grid grid-cols-[minmax(0,_1fr)_minmax(0,_1fr)] gap-[56px] [align-items:start]">
        <div className="aff-l">
          <Heading id="h-affects" className="sl-h max-w-[none] [font:700_clamp(28px,_4.2vw,_48px)/1.08_var(--serif)] tracking-[-.015em] text-(--text) max-w-[24ch]">
            What affects you
          </Heading>
          <p className="sl-p text-(--text-muted) text-[18px] mt-[12px] max-w-[62ch]">Enter your ZIP code to see the races on your ballot, or follow a race to get its filings and results by email.</p>
          <ZipFinder cycle={state.cycle} races={zipRaceIndex(state)} id="aff-zip" />
          <p className="aff-alt mt-[16px] text-(--text-muted) flex flex-wrap items-center [gap:4px_12px]">
            <TextLink href="/ballot">Or pick your county</TextLink>
          </p>
        </div>
        <div className="aff-r">
          <p className="[font:700_14px/1_var(--sans)] tracking-[0] text-(--text-subtle) mb-[14px]">Alerts</p>
          <ul className="alerts grid gap-[14px]" role="list">
            {examples.map((row) => (
              <li key={row.kind} className="al [padding:16px_18px] rounded-card [background:var(--surface)] [border:1px_solid_var(--border)] [box-shadow:var(--shadow)] text-(--text) [border-color:transparent] live">
                <p className="flex flex-wrap items-center gap-[8px] [font:700_14px/1.2_var(--sans)] tracking-[0]">
                  <Icon name="bell" size="xs" />
                  {row.kind}
                </p>
                <p className="al-t mt-[8px] text-[16px]">
                  <TextLink href={row.href}>{row.text}</TextLink>
                </p>
                <p className="al-m mt-[6px] text-[14px] text-(--text-muted)">Sample email alert{row.date ? ` · report filed ${row.date}` : ""}</p>
              </li>
            ))}
            <li className="al [padding:16px_18px] rounded-card [background:var(--surface)] [border:1px_solid_var(--border)] [box-shadow:var(--shadow)] text-(--text) [border-color:transparent]">
              <p className="flex flex-wrap items-center gap-[8px] [font:700_14px/1.2_var(--sans)] tracking-[0]">
                <Icon name="building" size="xs" />
                New candidate filing · Certified results
              </p>
              <p className="al-t mt-[8px] text-[16px]">Follow a race or candidate to get these by email.</p>
              <p className="al-m mt-[6px] text-[14px] text-(--text-muted)">
                <TextLink href="/account">My watchlist</TextLink>
              </p>
            </li>
            <li className="al [padding:16px_18px] rounded-card [background:var(--surface)] [border:1px_solid_var(--border)] [box-shadow:var(--shadow)] text-(--text) [border-color:transparent] soon-al">
              <p className="flex flex-wrap items-center gap-[8px] [font:700_14px/1.2_var(--sans)] tracking-[0]">
                <Icon name="flag" size="xs" />
                Bills and laws
                <span className="al-tag ml-auto [padding:3px_8px] rounded-[4px] text-[14px] tracking-[.08em] soon inline-flex items-center min-h-[24px] [padding:0_10px] mr-[6px] rounded-ui [font:700_14px/1_var(--sans)] tracking-normal text-(--accent-t) [border:1px_solid_rgb(126_154_227_/_55%)] [vertical-align:2px] [border-color:rgb(143_178_255_/_50%)] [background:rgb(60_90_166_/_22%)]">Coming next</span>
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
