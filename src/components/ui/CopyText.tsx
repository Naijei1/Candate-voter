"use client";

import { useState } from "react";
import { publishedCopy } from "@/lib/content/copy";
import { Button } from "./Button";

export function CopyText({ text }: { text: string | null }) {
  const [status, setStatus] = useState("");
  const value = publishedCopy(text);
  if (!value) return null;

  async function copy(content: string) {
    try {
      await navigator.clipboard.writeText(content);
      setStatus("Copied");
    } catch {
      setStatus("Select the text to copy it.");
    }
  }

  return (
    <div>
      <p>{value}</p>
      <Button variant="ghost" size="sm" onClick={() => void copy(value)}>Copy text</Button>
      <span role="status">{status}</span>
    </div>
  );
}
