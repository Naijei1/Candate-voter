"use client";
import { Button, CorrectionForm, Icon, Sheet } from "@/components/ui";
import { openReport, type ReportTarget } from "@/lib/hooks";
import { useEffect, useState } from "react";
export function ReportButton({ candidateId, className, children }: { candidateId?: string; className?: string; children?: React.ReactNode; }) { return (<Button variant="ghost" size="sm" className={className} type="button" onClick={() => openReport({ candidateId })}>{children ?? (<><Icon name="flag" size="sm" />Report an error</>)}</Button>); }
export function ReportDialog() {
  const [target, setTarget] = useState<ReportTarget>();
  useEffect(() => {
    const show = (event: Event) => setTarget({ ...(event as CustomEvent<ReportTarget>).detail, page: location.pathname });
    window.addEventListener("tv:report", show);
    return () => window.removeEventListener("tv:report", show); }, []);
  return <Sheet title="Report an error" open={!!target} onClose={() => setTarget(undefined)}><CorrectionForm candidateId={target?.candidateId} source={target?.page ?? null} /></Sheet>; }
