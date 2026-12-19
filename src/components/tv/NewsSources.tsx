import { SourceFooter } from "@/components/page/SourceFooter";
import type { NewsSource, StateNewsDirectory } from "@/lib/news/sources";
import { usageLine } from "@/lib/news/sources";
import { ExtLink } from "./ExtLink";

function rating(item: NewsSource): string {
  return item.ratings.map((row) => (row.rater ? `${row.label} · ${row.rater}` : row.label)).join("; ");
}

function SourceCard({ item }: { item: NewsSource }) {
  return (
    <li className={`ns-c grid gap-[8px] [padding:18px_20px] rounded-[12px] [background:var(--surface)] [border:1px_solid_var(--border)] [border-left:4px_solid_var(--border-strong)] [&.liberal]:[border-left:6px_solid_var(--party-d)] [&.conservative]:[border-left:6px_solid_var(--party-r)] [&_.lean]:[justify-self:start] [&_.lean]:[background:none] [&_p.lean]:[background:none] ${item.side}`}>
      <h4 className="ns-n [&_a]:inline-block [&_a]:min-w-[44px] [&_a]:py-[13px] [&_a]:-my-[13px] [&_a]:text-(--text) [font:700_18px/1.2_var(--serif)]">{item.site ? <ExtLink href={item.site} icon>{item.name}</ExtLink> : item.name}</h4>
      <p className={`lean inline-flex items-center min-h-[24px] p-0 rounded-none [font:700_14px/1.2_var(--sans)] tracking-[.02em] [border:0] text-(--text-muted) [background:none] [&.liberal]:text-(--text-muted) [&.liberal]:[border-color:var(--chip-border)] [&.liberal]:[background:none] [&.conservative]:text-(--text-muted) [&.conservative]:[border-color:var(--chip-border)] [&.conservative]:[background:none] font-semibold [&.liberal]:[border:0] [&.liberal]:p-0 [&.liberal]:rounded-none [&.liberal]:font-semibold [&.conservative]:[border:0] [&.conservative]:p-0 [&.conservative]:rounded-none [&.conservative]:font-semibold [&.official]:[background:none] [&.official]:[border:0] [&.official]:p-0 [&.official]:rounded-none [&.official]:text-(--text-muted) [&.official]:font-semibold ${item.side}`}>{rating(item)}</p>
      <p className="text-[16px] text-(--text)">{item.beat}</p>
      <p className="text-[14px] text-(--text-muted)">
        <span className={`ns-st inline-flex items-center min-h-[22px] [padding:0_8px] mr-[8px] rounded-[4px] [font:700_14px/1_var(--sans)] tracking-normal text-(--text) [border:1px_solid_var(--border-strong)] [&.live]:[background:var(--accent)] [&.live]:[border-color:var(--accent)] [&.live]:text-(--on-accent) ${item.feed ? "live" : ""}`}>{item.feed ? "Live headlines" : item.rights.kind === "commercial-prohibited" ? "Link only" : "Link out"}</span>
        {usageLine(item)}
      </p>
      <p className="ns-r [&_a]:text-(--link) text-[14px] text-(--text-subtle)">
        Reuse terms: {item.rights.label}
        {item.termsUrl ? (
          <>
            {" · "}
            <ExtLink href={item.termsUrl}>Read the terms</ExtLink>
          </>
        ) : null}
      </p>
    </li>
  );
}

export function NewsSources({ directory }: { directory: StateNewsDirectory }) {
  const liberal = directory.sources.filter((item) => item.side === "liberal");
  const conservative = directory.sources.filter((item) => item.side === "conservative");
  return (
    <section className="sec [@media(max-width:760px)]:mt-[48px] [margin-top:var(--sec-gap)] [&_.sec-head_+_.sec]:mt-[32px] [&_.sec_+_.sec]:mt-[56px] [@media(max-width:760px)]:[&_.sec-head_+_.sec]:mt-[24px] [@media(max-width:760px)]:[&_.sec_+_.sec]:mt-[40px] [@media(max-width:760px)]:[body:has(.phead)_&]:mt-[24px] ns mt-[64px]" id="sources" aria-labelledby="h-ns">
      <div className="sec-head flex [align-items:flex-end] justify-between gap-[16px] mb-[24px]">
        <div>
          <h2 id="h-ns" className="sec-t [body:has(.crumbs,_.page-root)_&:not(.sm)]:[border-left:0] [body:has(.crumbs,_.page-root)_&:not(.sm)]:pl-0 [body:has(.crumbs,_.page-root)_&]:[border-left-color:var(--red-600)] [body:has(.crumbs,_.page-root)_&]:[border-left:0] [body:has(.crumbs,_.page-root)_&]:pl-0 [font:700_var(--fs-3)/1.2_var(--serif)] tracking-[-.01em]">
            {directory.name} news sources
          </h2>
          <p className="sec-sub text-(--text-muted) [@media(min-width:761px)]:text-[16px] text-(--ink-2) mt-[6px] max-w-[64ch]">
            {directory.mix.liberal} liberal and {directory.mix.conservative} conservative outlets, side by side. We show headlines and links, never their articles.
          </p>
        </div>
      </div>
      <div className="ns-bal [&_i]:block [&_i]:rounded-[4px] [&_.liberal]:[background:var(--dem)] [&_.conservative]:[background:var(--rep)] flex gap-[4px] h-[8px] mb-[20px]" aria-hidden="true">
        <i className="liberal" style={{ flexGrow: directory.mix.liberal }} />
        <i className="conservative" style={{ flexGrow: directory.mix.conservative }} />
      </div>
      <div className="ns-g [&_ul]:grid [&_ul]:gap-[12px] [@media(max-width:900px)]:grid-cols-[1fr] grid [grid-template-columns:1fr_1fr] gap-[20px]">
        <div>
          <h3 className="ns-h [&_.lean]:text-[14px] flex items-center gap-[10px] mb-[12px] [font:600_16px/1.2_var(--sans)] text-(--text-muted)">
            <span className={leanClasses}>Liberal</span> {liberal.length} outlets
          </h3>
          <ul role="list">
            {liberal.map((item) => (
              <SourceCard key={item.id} item={item} />
            ))}
          </ul>
        </div>
        <div>
          <h3 className="ns-h [&_.lean]:text-[14px] flex items-center gap-[10px] mb-[12px] [font:600_16px/1.2_var(--sans)] text-(--text-muted)">
            <span className="lean inline-flex items-center min-h-[24px] p-0 rounded-none [font:700_14px/1.2_var(--sans)] tracking-[.02em] [border:0] text-(--text-muted) [background:none] [&.liberal]:text-(--text-muted) [&.liberal]:[border-color:var(--chip-border)] [&.liberal]:[background:none] [&.conservative]:text-(--text-muted) [&.conservative]:[border-color:var(--chip-border)] [&.conservative]:[background:none] font-semibold [&.liberal]:[border:0] [&.liberal]:p-0 [&.liberal]:rounded-none [&.liberal]:font-semibold [&.conservative]:[border:0] [&.conservative]:p-0 [&.conservative]:rounded-none [&.conservative]:font-semibold [&.official]:[background:none] [&.official]:[border:0] [&.official]:p-0 [&.official]:rounded-none [&.official]:text-(--text-muted) [&.official]:font-semibold conservative">Conservative</span> {conservative.length} outlets
          </h3>
          <ul role="list">
            {conservative.map((item) => (
              <SourceCard key={item.id} item={item} />
            ))}
          </ul>
        </div>
      </div>
      <SourceFooter open summary="Lean key" className="srcd [&_>_summary]:cursor-pointer [&_>_summary]:inline-flex [&_>_summary]:items-center [&_>_summary]:min-h-[44px] [&_>_summary]:font-semibold [&_>_summary]:text-(--link) [&[open]_>_summary]:mb-[4px] max-w-[none] ns-key [&_dl]:grid [&_dl]:grid-cols-[repeat(auto-fit,_minmax(220px,_1fr))] [&_dl]:[gap:12px_24px] [&_dl]:mt-[12px] [&_dt]:flex [&_dt]:flex-wrap [&_dt]:gap-[6px] [&_dt]:font-bold [&_dt]:text-(--text) [&_dt]:text-[16px] [&_dd]:[margin:4px_0_0] [&_dd]:text-[14px] [&_dd]:text-(--text-muted) mt-[20px]">
        <dl>
          <div>
            <dt>
              <span className={leanClasses}>Liberal</span> <span className="lean inline-flex items-center min-h-[24px] p-0 rounded-none [font:700_14px/1.2_var(--sans)] tracking-[.02em] [border:0] text-(--text-muted) [background:none] [&.liberal]:text-(--text-muted) [&.liberal]:[border-color:var(--chip-border)] [&.liberal]:[background:none] [&.conservative]:text-(--text-muted) [&.conservative]:[border-color:var(--chip-border)] [&.conservative]:[background:none] font-semibold [&.liberal]:[border:0] [&.liberal]:p-0 [&.liberal]:rounded-none [&.liberal]:font-semibold [&.conservative]:[border:0] [&.conservative]:p-0 [&.conservative]:rounded-none [&.conservative]:font-semibold [&.official]:[background:none] [&.official]:[border:0] [&.official]:p-0 [&.official]:rounded-none [&.official]:text-(--text-muted) [&.official]:font-semibold conservative">Conservative</span>
            </dt>
            <dd>The outlet’s political lean. Blue and red always come with the word.</dd>
          </div>
          <div>
            <dt>MBFC</dt>
            <dd>Rated by Media Bias/Fact Check.</dd>
          </div>
          <div>
            <dt>AllSides</dt>
            <dd>Rated by AllSides Media Bias Ratings.</dd>
          </div>
          <div>
            <dt>“Perspective”</dt>
            <dd>Not rated by either. The label comes from the outlet’s own stated mission.</dd>
          </div>
          <div>
            <dt>
              <span className="lean inline-flex items-center min-h-[24px] p-0 rounded-none [font:700_14px/1.2_var(--sans)] tracking-[.02em] [border:0] text-(--text-muted) [background:none] [&.liberal]:text-(--text-muted) [&.liberal]:[border-color:var(--chip-border)] [&.liberal]:[background:none] [&.conservative]:text-(--text-muted) [&.conservative]:[border-color:var(--chip-border)] [&.conservative]:[background:none] font-semibold [&.liberal]:[border:0] [&.liberal]:p-0 [&.liberal]:rounded-none [&.liberal]:font-semibold [&.conservative]:[border:0] [&.conservative]:p-0 [&.conservative]:rounded-none [&.conservative]:font-semibold [&.official]:[background:none] [&.official]:[border:0] [&.official]:p-0 [&.official]:rounded-none [&.official]:text-(--text-muted) [&.official]:font-semibold official">Official statement</span>
            </dt>
            <dd>From a candidate’s or officeholder’s own office. No lean label.</dd>
          </div>
        </dl>
      </SourceFooter>
    </section>
  );
}

const leanClasses = [
  "lean inline-flex items-center min-h-[24px] p-0 rounded-none [font:700_14px/1.2_var(--sans)] tracking-[.02em]",
  "[border:0] text-(--text-muted) [background:none] [&.liberal]:text-(--text-muted)",
  "[&.liberal]:[border-color:var(--chip-border)] [&.liberal]:[background:none] [&.conservative]:text-(--text-muted)",
  "[&.conservative]:[border-color:var(--chip-border)] [&.conservative]:[background:none] font-semibold",
  "[&.liberal]:[border:0] [&.liberal]:p-0 [&.liberal]:rounded-none [&.liberal]:font-semibold",
  "[&.conservative]:[border:0] [&.conservative]:p-0 [&.conservative]:rounded-none [&.conservative]:font-semibold",
  "[&.official]:[background:none] [&.official]:[border:0] [&.official]:p-0 [&.official]:rounded-none",
  "[&.official]:text-(--text-muted) [&.official]:font-semibold liberal",
].join(" ");
