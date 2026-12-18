import React from "react";
import { formatInstant, instantDateTime } from "@/lib/format";

export function DataRefreshedBanner({
  refreshedAt,
  compact = false,
}: {
  refreshedAt?: string | null;
  compact?: boolean;
}) {
  const text = formatInstant(refreshedAt);
  if (!text) return null;
  const dateTime = instantDateTime(refreshedAt);
  return (
    <p
      data-testid="data-refreshed"
      className={
        compact
          ? "glass-chip text-xs text-ink"
          : "rounded-lg border border-line bg-card px-3 py-2 text-sm text-muted"
      }
    >
      Filings checked {dateTime ? <time dateTime={dateTime}>{text}</time> : text}
    </p>
  );
}
