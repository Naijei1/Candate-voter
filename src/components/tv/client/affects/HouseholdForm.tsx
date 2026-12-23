"use client";
import { Button } from "@/components/ui";
import { SelectMenu } from "@/components/select-menu";
import { DETAIL_KEYS, DETAIL_LABELS, DETAIL_OPTIONS, type DetailKey, type Household } from "@/lib/affects/types";

export function HouseholdForm({
  household,
  used,
  savedCount,
  canDelete,
  onChange,
  onDelete,
}: {
  household: Household;
  used: Set<DetailKey>;
  savedCount: number;
  canDelete: boolean;
  onChange: (key: DetailKey, value: string) => void;
  onDelete: () => void;
}) {
  const summary = savedCount ? `Household details: ${savedCount} saved on this device` : "Add household details (optional)";
  return (
    <section className="frame aff-form">
      <details className="disc">
        <summary>{summary}</summary>
        <div className="aff-fields">
          {DETAIL_KEYS.map((key) => (
            <div key={key}>
              <SelectMenu label={DETAIL_LABELS[key]} value={household[key] ?? ""} options={DETAIL_OPTIONS[key]} onChange={(value) => onChange(key, value)} />
              {!used.has(key) ? <p className="muted">No law listed here uses this yet.</p> : null}
            </div>
          ))}
        </div>
      </details>
      <div className="frame-f aff-foot">
        <p>Household details stay in this browser. We never receive or sell them.</p>
        <Button variant="secondary" type="button" disabled={!canDelete} onClick={onDelete}>
          Delete my details
        </Button>
      </div>
    </section>
  );
}
