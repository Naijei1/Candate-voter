import { DocumentLink } from "@/components/ui/TextLink";
import React, { type ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";

export function ExtLink({ href, children, className, icon = false, title, label }: { href: string; children: ReactNode; className?: string; icon?: boolean; title?: string; label?: string }) {
  return (<DocumentLink className={className} href={href} target="_blank" rel="noopener noreferrer" title={title}>{children}{label ? <span className="sr">{` (${label})`}</span> : null}{icon ? <Icon name="ext" size="xs" /> : null}<span className="sr"> (opens in new tab)</span></DocumentLink>);
}
