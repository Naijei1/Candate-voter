import Link from "next/link";
import { stateConfig } from "@/lib/states";
import { alertExamples, zipRaceIndex } from "@/lib/tv/home";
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
          <Heading id="h-affects" className="sl-h">
            What affects you
          </Heading>
          <p className="sl-p">Enter your ZIP code to see the races on your ballot, or follow a race to get its filings and results by email.</p>
          <ZipFinder cycle={state.cycle} races={zipRaceIndex(state)} id="aff-zip" />
          <p className="aff-alt">
            <Link href="/ballot">Or pick your county</Link>
          </p>
        </div>
        <div className="aff-r">
          <p className="aff-h">Alerts</p>
          <ul className="alerts" role="list">
            {examples.map((row) => (
              <li key={row.kind} className="al live">
                <p className="al-k">
                  <Icon name="bell" size="xs" />
                  {row.kind}
                </p>
                <p className="al-t">
                  <Link href={row.href}>{row.text}</Link>
                </p>
                <p className="al-m">Sample email alert{row.date ? ` · report filed ${row.date}` : ""}</p>
              </li>
            ))}
            <li className="al">
              <p className="al-k">
                <Icon name="building" size="xs" />
                New candidate filing · Certified results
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
              <p className="al-t">When a bill passes in Frankfort or Washington, we will say how it may affect your ZIP code, and say so when it will not. Find My Statutes comes with it.</p>
              <p className="al-m">No bill alerts have been sent yet.</p>
            </li>
          </ul>
        </div>
      </div>
    </section>
  );
}
