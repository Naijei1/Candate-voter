import { SourceText } from "@/components/tv/SourceText";
import { dayLabel } from "@/lib/client";
import { matchReason } from "@/lib/affects/rank";
import { DETAIL_OPTIONS, STAGE_LABELS, type Action, type AffectsPlace, type Household, type Stage } from "@/lib/affects/types";

const STAGE_FILL: Record<Stage, number> = { proposed: 1, review: 2, passed: 3, effect: 4 };

export function StageBadge({ stage, date }: { stage: Stage; date?: string }) {
  const fill = STAGE_FILL[stage];
  return (
    <span className="stage">
      <span className="stage-track" aria-hidden="true">
        {[1, 2, 3, 4].map((n) => (
          <i key={n} data-on={n <= fill ? "" : undefined} />
        ))}
      </span>
      <span>{STAGE_LABELS[stage]}</span>
      {date ? <span className="muted">{stage === "passed" || stage === "effect" ? `Signed into law ${dayLabel(date)}` : dayLabel(date)}</span> : null}
    </span>
  );
}

function voteLine(action: Action, place: AffectsPlace | null): string {
  if (!place) return "Add your ZIP to see how your House member voted.";
  if (place.state !== "KY") return "House votes for this state are not in our records here.";
  const districts = place.areas.congress;
  if (place.missing.includes("congress")) return "Could not confirm";
  if (districts.length === 0) return "Could not confirm";
  if (districts.length > 1) return "This ZIP touches more than one House district. Add your street address to confirm yours.";
  const number = districts[0]?.number ?? String(Number(districts[0]?.id.slice(-2) ?? ""));
  if (number === "4") return "We do not have the District 4 member's vote.";
  const row = action.votes[number];
  if (!row || !action.houseVote) return "We do not have this member's vote.";
  return `${row.name}, District ${number}: ${row.vote}. House roll call ${action.houseVote.roll}, ${dayLabel(action.houseVote.date)}. Senate votes are not in our records.`;
}

function choseLabel(action: Action, household: Household): string {
  for (const effect of action.effects) {
    const [key, value] = effect.tag.split(":") as [keyof Household, string];
    if (household[key] === value) return DETAIL_OPTIONS[key].find((option) => option.value === value)?.label ?? value;
  }
  return "";
}

export function ActionCard({ action, household, place }: { action: Action; household: Household; place: AffectsPlace | null }) {
  const match = matchReason(action, household);
  const showEstimate = Boolean(action.estimate?.assumptions.length);
  return (
    <article className="frame">
      <div className="frame-b grid gap-3">
        <div className="aff-top">
          <span className="ui-badge">Federal</span>
          <StageBadge stage={action.stage} date={action.stageDate} />
        </div>
        <h3>{action.title}</h3>
        <p className="muted">
          {action.bill}
          {action.lawNumber ? ` · ${action.lawNumber}` : ""}
        </p>
        {action.answer ? <p className="aff-answer">{action.answer}</p> : null}
        {match ? (
          <p className="aff-why">
            Possible effect for you: {match.effect} Shown first because you chose: {choseLabel(action, household)}.
          </p>
        ) : null}
        {showEstimate && action.estimate ? (
          <div>
            <p>Estimate, not your actual cost</p>
            <p>{action.estimate.text}</p>
            <ul>
              {action.estimate.assumptions.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
      <details className="disc">
        <summary>Read the full analysis</summary>
        <dl className="facts">
          {action.rows.map((row) => (
            <div key={row.key}>
              <dt>{row.label}</dt>
              <dd>
                {row.text}
                {row.section ? ` ${row.section}` : ""}
              </dd>
            </div>
          ))}
          {action.next ? (
            <div>
              <dt>Next step and how to comment</dt>
              <dd>
                {action.next.text}
                {action.next.date ? ` ${dayLabel(action.next.date)}` : ""}
                {action.next.href ? (
                  <>
                    {" "}
                    <SourceText href={action.next.href}>Official page</SourceText>
                  </>
                ) : null}
              </dd>
            </div>
          ) : null}
          <div>
            <dt>How your House member voted</dt>
            <dd>{voteLine(action, place)}</dd>
          </div>
          <div>
            <dt>Sources</dt>
            <dd className="flex flex-wrap gap-3">
              {action.sources.map((source) => (
                <SourceText key={source.href} href={source.href}>
                  {source.label}
                </SourceText>
              ))}
            </dd>
          </div>
        </dl>
        {action.missing.length ? <p className="frame-f">Not in our record: {action.missing.join(", ")}.</p> : null}
      </details>
    </article>
  );
}
