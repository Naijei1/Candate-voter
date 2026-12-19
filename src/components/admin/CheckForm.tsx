"use client";
import { Button, Input, Select } from "@/components/ui";

import { useState } from "react";

export function CheckForm() {
  const [targetType, setTargetType] = useState("race");
  const [targetId, setTargetId] = useState("");
  const [note, setNote] = useState("");
  const [message, setMessage] = useState<string | null>(null);

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage(null);
    const response = await fetch("/api/admin/checks", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ targetType, targetId, note }),
    });
    const body = await response.json().catch(() => ({}));
    setMessage(response.ok ? "Saved. It shows on that record." : (body.message ?? "Not saved."));
  }

  return (
    <form className="finder" onSubmit={save}>
      <Select
        label="Record"
        value={targetType}
        onChange={(value) => setTargetType(value)}
        options={[{ value: "race", label: "Race" }, { value: "candidate", label: "Candidate" }]}
      />
      <Input label="Id" value={targetId} onChange={(event) => setTargetId(event.target.value)} required />
      <Input label="Note" value={note} onChange={(event) => setNote(event.target.value)} maxLength={280} />
      <Button variant="primary" type="submit">
        Record check
      </Button>
      {message ? <p role="status">{message}</p> : null}
    </form>
  );
}
