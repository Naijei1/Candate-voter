"use client";
import { useState, type FormEvent } from "react";
import { withBasePath } from "./site";
export function useCorrection(source: string | null, raceId?: string, candidateId?: string) {
  const [pending, setPending] = useState(false); const [status, setStatus] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) { event.preventDefault();
    if (pending) return;
    const form = event.currentTarget; const data = new FormData(form); const note = String(data.get("note") ?? "").trim();
    if (!note) { setStatus("Enter a correction."); return; }
    setPending(true); setStatus(""); try {
      const response = await fetch(withBasePath("/api/corrections"), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({
          raceId, candidateId, website: data.get("website"), note: source && source.length + note.length + 2 <= 2000 ? `${note}\n\n${source}` : note, }), });
      if (response.ok && (await response.json()).stored !== false) { form.reset(); setStatus("Correction sent."); } else {
        setStatus(response.status === 429 ? "Too many reports. Try again later." : "Couldn’t send the correction. Try again."); }
    } catch { setStatus("Couldn’t send the correction. Try again."); } finally { setPending(false); } }
  return { pending, submit, status };
}
