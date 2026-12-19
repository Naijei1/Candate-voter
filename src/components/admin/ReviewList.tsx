"use client";
import { Button, Select } from "@/components/ui";

import { useState } from "react";

const STATUSES = ["new", "reviewing", "fixed", "rejected"] as const;

type ReviewRow = {
  correctionId: string;
  note: string;
  createdAt: string;
  raceId: string | null;
  candidateId: string | null;
  status: (typeof STATUSES)[number];
  statusLog: { at: string; status: string; }[];
};

export function ReviewList({ items }: { items: ReviewRow[]; }) {
  const [rows, setRows] = useState(items);
  const [message, setMessage] = useState<string | null>(null);

  async function save(correctionId: string, status: string) {
    setMessage(null);
    const response = await fetch("/api/admin/corrections", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ correctionId, status }),
    });
    if (!response.ok) {
      setMessage("Status was not saved.");
      return;
    }
    setRows((current) =>
      current.map((row) =>
        row.correctionId === correctionId ? { ...row, status: status as ReviewRow["status"] } : row,
      ),
    );
    setMessage("Saved.");
  }

  if (rows.length === 0) return <p>No reports yet.</p>;
  return (
    <ul className="plain-list [&.admin-l]:mt-[24px] [&.admin-l]:[border-top:1px_solid_var(--border)] [&.admin-l]:max-w-[none] [&.admin-l_li]:max-w-[none] [&.admin-l_li]:[border-bottom:1px_solid_var(--border)] [&.admin-l_a]:flex [&.admin-l_a]:items-center [&.admin-l_a]:min-h-[56px] [&.admin-l_a]:font-semibold">
      {rows.map((item) => (
        <li key={item.correctionId}>
          <p>{item.note}</p>
          <p className="hint block mt-[6px] text-[16px] text-(--ink-2) [&_a]:text-(--ink-2)">
            {item.status} · {item.createdAt}
            {item.raceId ? ` · ${item.raceId}` : ""}
            {item.candidateId ? ` · ${item.candidateId}` : ""}
          </p>
          <Select
            label="Status"
            defaultValue={item.status}
            id={`status-${item.correctionId}`}
            name={item.correctionId}
            options={[...STATUSES.map((status) => ({ value: status, label: status }))]}
          />
          <Button
            variant="primary"
            type="button"
            onClick={() => {
              const selected = document.getElementById(`status-${item.correctionId}`) as HTMLButtonElement | null;
              if (selected) void save(item.correctionId, selected.value);
            }}
          >
            Save status
          </Button>
          {item.statusLog.length > 0 ? (
            <ul>
              {item.statusLog.map((event) => (
                <li key={`${event.at}-${event.status}`}>
                  {event.status} · {event.at}
                </li>
              ))}
            </ul>
          ) : null}
        </li>
      ))}
      {message ? <li role="status">{message}</li> : null}
    </ul>
  );
}
