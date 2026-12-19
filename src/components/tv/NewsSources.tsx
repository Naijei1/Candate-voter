import { SourceFooter } from "@/components/page/SourceFooter";
import type { NewsSource, StateNewsDirectory } from "@/lib/news/sources";
import { usageLine } from "@/lib/news/sources";
import { ExtLink } from "./ExtLink";

function rating(item: NewsSource): string {
  return item.ratings.map((row) => (row.rater ? `${row.label} · ${row.rater}` : row.label)).join("; ");
}

function SourceCard({ item }: { item: NewsSource }) {
  return (
    <li className={`ns-c grid gap-[8px] [padding:18px_20px] rounded-card [background:var(--surface)] [border:1px_solid_var(--border)] [border-left:4px_solid_var(--border-strong)] ${item.side}`}>
      <h4 className="ns-n [font:700_18px/1.2_var(--serif)]">{item.site ? <ExtLink href={item.site} icon>{item.name}</ExtLink> : item.name}</h4>
      <p className={`lean inline-flex items-center min-h-[24px] p-0 rounded-none [font:700_14px/1.2_var(--sans)] tracking-[.02em] [border:0] text-(--text-muted) [background:none] font-semibold ${item.side}`}>{rating(item)}</p>
      <p className="text-[16px] text-(--text)">{item.beat}</p>
      <p className="text-[14px] text-(--text-muted)">
        <span className={`ns-st inline-flex items-center min-h-[22px] [padding:0_8px] mr-[8px] rounded-[4px] [font:700_14px/1_var(--sans)] tracking-normal text-(--text) [border:1px_solid_var(--border-strong)] ${item.feed ? "live" : ""}`}>{item.feed ? "Live headlines" : item.rights.kind === "commercial-prohibited" ? "Link only" : "Link out"}</span>
        {usageLine(item)}
      </p>
      <p className="ns-r text-[14px] text-(--text-subtle)">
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
    <section className="sec [margin-top:var(--sec-gap)] ns mt-[64px]" id="sources" aria-labelledby="h-ns">
      <div className="sec-head flex [align-items:flex-end] justify-between gap-[16px] mb-[24px]">
        <div>
          <h2 id="h-ns" className="sec-t [font:700_var(--fs-3)/1.2_var(--serif)] tracking-[-.01em]">
            {directory.name} news sources
          </h2>
          <p className="sec-sub text-(--text-muted) text-(--ink-2) mt-[6px] max-w-[64ch]">
            {directory.mix.liberal} liberal and {directory.mix.conservative} conservative outlets, side by side. We show headlines and links, never their articles.
          </p>
        </div>
      </div>
      <div className="ns-bal flex gap-[4px] h-[8px] mb-[20px]" aria-hidden="true">
        <i className="liberal" style={{ flexGrow: directory.mix.liberal }} />
        <i className="conservative" style={{ flexGrow: directory.mix.conservative }} />
      </div>
      <div className="ns-g grid [grid-template-columns:1fr_1fr] gap-[20px]">
        <div>
          <h3 className="ns-h flex items-center gap-[10px] mb-[12px] [font:600_16px/1.2_var(--sans)] text-(--text-muted)">
            <span className={leanClasses}>Liberal</span> {liberal.length} outlets
          </h3>
          <ul role="list">
            {liberal.map((item) => (
              <SourceCard key={item.id} item={item} />
            ))}
          </ul>
        </div>
        <div>
          <h3 className="ns-h flex items-center gap-[10px] mb-[12px] [font:600_16px/1.2_var(--sans)] text-(--text-muted)">
            <span className="lean inline-flex items-center min-h-[24px] p-0 rounded-none [font:700_14px/1.2_var(--sans)] tracking-[.02em] [border:0] text-(--text-muted) [background:none] font-semibold conservative">Conservative</span> {conservative.length} outlets
          </h3>
          <ul role="list">
            {conservative.map((item) => (
              <SourceCard key={item.id} item={item} />
            ))}
          </ul>
        </div>
      </div>
      <SourceFooter open summary="Lean key" className="srcd max-w-[none] ns-key mt-[20px]">
        <dl>
          <div>
            <dt>
              <span className={leanClasses}>Liberal</span> <span className="lean inline-flex items-center min-h-[24px] p-0 rounded-none [font:700_14px/1.2_var(--sans)] tracking-[.02em] [border:0] text-(--text-muted) [background:none] font-semibold conservative">Conservative</span>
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
              <span className="lean inline-flex items-center min-h-[24px] p-0 rounded-none [font:700_14px/1.2_var(--sans)] tracking-[.02em] [border:0] text-(--text-muted) [background:none] font-semibold official">Official statement</span>
            </dt>
            <dd>From a candidate’s or officeholder’s own office. No lean label.</dd>
          </div>
        </dl>
      </SourceFooter>
    </section>
  );
}

const leanClasses = "lean inline-flex items-center min-h-[24px] p-0 rounded-none [font:700_14px/1.2_var(--sans)] tracking-[.02em] [border:0] text-(--text-muted) [background:none] font-semibold liberal";
