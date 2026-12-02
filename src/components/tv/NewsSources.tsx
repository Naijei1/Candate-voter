import type { NewsSource, StateNewsDirectory } from "@/lib/news/sources";
import { usageLine } from "@/lib/news/sources";
import { ExtLink } from "./ExtLink";

function rating(item: NewsSource): string {
  return item.ratings.map((row) => (row.rater ? `${row.label} · ${row.rater}` : row.label)).join("; ");
}

function SourceCard({ item }: { item: NewsSource }) {
  return (
    <li className={`ns-c ${item.side}`}>
      <h4 className="ns-n">{item.site ? <ExtLink href={item.site} icon>{item.name}</ExtLink> : item.name}</h4>
      <p className={`lean ${item.side}`}>{rating(item)}</p>
      <p className="ns-b">{item.beat}</p>
      <p className="ns-u">
        <span className={`ns-st${item.feed ? " live" : ""}`}>{item.feed ? "Live headlines" : item.rights.kind === "commercial-prohibited" ? "Link only" : "Link out"}</span>
        {usageLine(item)}
      </p>
      <p className="ns-r">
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

/** One state's six outlets, three liberal beside three conservative, with the lean key. Headlines and links only. */
export function NewsSources({ directory }: { directory: StateNewsDirectory }) {
  const liberal = directory.sources.filter((item) => item.side === "liberal");
  const conservative = directory.sources.filter((item) => item.side === "conservative");
  return (
    <section className="sec ns" id="sources" aria-labelledby="h-ns">
      <div className="sec-head">
        <div>
          <h2 id="h-ns" className="sec-t">
            {directory.name} news sources
          </h2>
          <p className="sec-sub">
            {directory.mix.liberal} liberal and {directory.mix.conservative} conservative outlets, side by side. We show headlines and links, never their articles.
          </p>
        </div>
      </div>
      <div className="ns-bal" aria-hidden="true">
        <i className="liberal" style={{ flexGrow: directory.mix.liberal }} />
        <i className="conservative" style={{ flexGrow: directory.mix.conservative }} />
      </div>
      <div className="ns-g">
        <div>
          <h3 className="ns-h">
            <span className="lean liberal">Liberal</span> {liberal.length} outlets
          </h3>
          <ul role="list">
            {liberal.map((item) => (
              <SourceCard key={item.id} item={item} />
            ))}
          </ul>
        </div>
        <div>
          <h3 className="ns-h">
            <span className="lean conservative">Conservative</span> {conservative.length} outlets
          </h3>
          <ul role="list">
            {conservative.map((item) => (
              <SourceCard key={item.id} item={item} />
            ))}
          </ul>
        </div>
      </div>
      <details className="srcd ns-key" open>
        <summary>Lean key</summary>
        <dl>
          <div>
            <dt>
              <span className="lean liberal">Liberal</span> <span className="lean conservative">Conservative</span>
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
              <span className="lean official">Official statement</span>
            </dt>
            <dd>From a candidate’s or officeholder’s own office. No lean label.</dd>
          </div>
        </dl>
      </details>
    </section>
  );
}
