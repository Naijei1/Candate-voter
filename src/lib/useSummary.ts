"use client";

import { useEffect, useState } from "react";
import { withBasePath } from "@/lib/site";
type Claim = {
  text: string;
};
type Summary = {
  mode: "ai" | "records";
  differ: Claim[];
  agree: Claim[];
};

export function useSummary(race: string) {
  const [result, setResult] = useState<{
    race: string;
    summary: Summary | null;
  }>();
  useEffect(() => {
    const controller = new AbortController();
    const {
      signal
    } = controller;
    async function load() {
      const url = withBasePath(`/api/compare?race=${encodeURIComponent(race)}`);
      try {
        const response = await fetch(url, {
          signal,
          headers: {
            accept: "application/json"
          }
        });
        const data: Summary | null = response.ok ? await response.json() : null;
        const summary = data?.mode === "ai" && (data.agree.length || data.differ.length) ? data : null;
        if (!signal.aborted) setResult({
          race,
          summary
        });
      } catch {
        if (!signal.aborted) setResult({
          race,
          summary: null
        });
      }
    }
    void load();
    return () => controller.abort();
  }, [race]);
  return result?.race === race ? result.summary : undefined;
}
