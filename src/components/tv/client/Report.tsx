"use client";
import { Sheet, Button, Input, Textarea } from "@/components/ui";

import { useEffect, useRef, useState } from "react";
import { withBasePath } from "@/lib/base-path";
import { Icon } from "@/components/ui/Icon";
import { openReport, toast, type ReportTarget } from "./device";

const MAX_NOTE = 2000;

export function ReportButton({ candidateId, className, children }: { candidateId?: string; className?: string; children?: React.ReactNode; }) {
  return (
    <Button variant="ghost" size="sm" className={className} type="button" onClick={() => openReport({ candidateId })}>
      {children ?? (
        <>
          <Icon name="flag" size="sm" />
          Report an error
        </>
      )}
    </Button>
  );
}

export function ReportDialog() {
  const [open, setOpen] = useState(false);
  const whatRef = useRef<HTMLTextAreaElement>(null);
  const [target, setTarget] = useState<ReportTarget>({});
  const [page, setPage] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onOpen = (event: Event) => {
      const detail = ((event as CustomEvent).detail ?? {}) as ReportTarget;
      setTarget(detail);
      setError(null);
      setPage(`${document.title.replace(/ · THE VOTE$/, "")} (${location.pathname})`);
      setOpen(true);
    };
    window.addEventListener("tv:report", onOpen);
    return () => window.removeEventListener("tv:report", onOpen);
  }, []);

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const what = String(data.get("what") ?? "").trim();
    if (!what) {
      whatRef.current?.focus();
      return;
    }
    const source = String(data.get("source") ?? "").trim();
    const note = [what, source ? `Source: ${source}` : null, `Page: ${page}`].filter(Boolean).join("\n");
    if (note.length > MAX_NOTE) {
      setError(`Too long by ${note.length - MAX_NOTE} characters. Shorten the description or the source link.`);
      whatRef.current?.focus();
      return;
    }
    setSending(true);
    setError(null);
    try {
      const response = await fetch(withBasePath("/api/corrections"), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ candidateId: target.candidateId, note, website: String(data.get("website") ?? "") }),
      });
      const body = (await response.json().catch(() => ({}))) as { stored?: boolean; message?: string; };
      if (!response.ok || body.stored === false) {
        setError(body.message ?? "Couldn't send. Try again.");
        return;
      }
      form.reset();
      setOpen(false);
      toast("Report sent. Thank you.");
    } catch {
      setError("Couldn't send. Check your connection and try again.");
    } finally {
      setSending(false);
    }
  };

  return (
    <Sheet title="Report an error" open={open} onClose={() => setOpen(false)} initialFocus={whatRef}>
      <form className="ui-report" onSubmit={submit} noValidate>
        <div className="field flex flex-col gap-[6px] [&_label]:text-[16px] [&_label]:font-semibold">
          <Textarea
            label="What is wrong?"
            ref={whatRef}
            id="rp-what"
            name="what"
            rows={4}
            required
            maxLength={1500}
            placeholder="For example: the filing date for this candidate is wrong…"
          />
        </div>
        <div className="field flex flex-col gap-[6px] [&_label]:text-[16px] [&_label]:font-semibold">
          <Input
            label="Link to a source that shows the right information (optional)"
            id="rp-src"
            name="source"
            type="url"
            inputMode="url"
            autoComplete="off"
            placeholder="https://"
          />
        </div>
        <div className="field flex flex-col gap-[6px] [&_label]:text-[16px] [&_label]:font-semibold">
          <Input label="Page" id="rp-page" readOnly value={page} />
        </div>
        <div className="hp" aria-hidden="true">
          <Input label="Website" id="rp-web" name="website" tabIndex={-1} autoComplete="off" />
        </div>
        {error ? (
          <p className="err-msg text-(--err) flex gap-[6px] items-center text-(--err) text-[16px] font-semibold" role="alert">
            {error}
          </p>
        ) : null}
        <div className="row flex flex-wrap gap-[12px] items-center">
          <Button variant="primary" type="submit" disabled={sending}>
            {sending ? "Sending…" : "Send report"}
          </Button>
          <Button variant="ghost" type="button" onClick={() => setOpen(false)}>
            Cancel
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
