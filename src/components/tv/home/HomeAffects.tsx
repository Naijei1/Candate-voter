import Link from "next/link";
import { stateConfig } from "@/lib/states";
import { alertExamples, zipRaceIndex } from "@/lib/tv/home";
import { eyebrow } from "@/lib/tv/nav";
import { ZipFinder } from "../client/home/Locate";
import { Icon } from "../Icon";

/** Section 8: a ZIP code to your races today, and an honest look at the law alerts that come next. */
export function HomeAffects({ headingLevel = 2 }: { headingLevel?: 1 | 2 }) {
  const state = stateConfig();
  const examples = alertExamples();
  const Heading = headingLevel === 1 ? "h1" : "h2";
  return (
    <section className="hs hs-aff" id="affects" aria-labelledby="h-affects">
      <div className="wrap aff-g">
        <div className="aff-l">
          <p className="eyebrow">{eyebrow("affects")}</p>
          <Heading id="h-affects" className="sl-h">
            Laws change. Know what it means <span className="acc">for you.</span>
          </Heading>
          <p className="sl-p">Enter your ZIP code to see the races on your ballot. Alerts that explain new bills and laws for your ZIP are coming next.</p>
          <ZipFinder cycle={state.cycle} races={zipRaceIndex(state)} id="aff-zip" />
          <p className="aff-alt">
            <span className="soon">Coming next</span> Find My Statutes. <Link href="/ballot">Or pick your county</Link>
          </p>
        </div>
        <div className="aff-r">
          <h3 className="aff-h">Alerts</h3>
          <ul className="alerts" role="list">
            {examples.map((row) => (
              <li key={row.kind} className="al live">
                <p className="al-k">
                  <Icon name="bell" size="xs" />
                  {row.kind}
                  <span className="al-tag">Live</span>
                </p>
                <p className="al-t">
                  <Link href={row.href}>{row.text}</Link>
                </p>
                <p className="al-m">Example email alert{row.date ? ` · report filed ${row.date}` : ""}</p>
              </li>
            ))}
            <li className="al">
              <p className="al-k">
                <Icon name="building" size="xs" />
                New candidate filing · Certified results
                <span className="al-tag">Live</span>
              </p>
              <p className="al-t">Follow a race or candidate to get these by email.</p>
              <p className="al-m">
                <Link href="/account">My watchlist</Link>
              </p>
            </li>
            <li className="al soon-al">
              <p className="al-k">
                <Icon name="flag" size="xs" />
                Bills and laws
                <span className="al-tag soon">Coming next</span>
              </p>
              <p className="al-t">When a bill passes in Frankfort or Washington, we will say how it may affect your ZIP code, and say so when it will not.</p>
              <p className="al-m">No bill alerts have been sent yet.</p>
            </li>
          </ul>
        </div>
      </div>
    </section>
  );
}
