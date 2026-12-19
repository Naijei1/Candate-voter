import type { ReactNode } from "react";
import { Empty } from "@/components/ui/Guide";

type Props = { title: string; hint?: ReactNode; action?: ReactNode; children?: ReactNode };

export function EmptyState({ title, hint, action, children }: Props) {
  return <Empty title={title} action={action}>{hint}{children}</Empty>;
}
