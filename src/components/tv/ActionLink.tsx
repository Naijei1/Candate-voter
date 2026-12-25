import type { ComponentProps, ReactNode } from "react";
import { Icon, NavigationLink as Link } from "@/components/ui";

type Props = { href: string; children: ReactNode; icon?: ComponentProps<typeof Icon>["name"]; className?: string; rel?: string; "data-ask"?: string };

export function ActionLink({ href, children, icon, className = "", rel, "data-ask": ask }: Props) {
  return (
    <Link data-block className={`act ${className}`.trim()} href={href} rel={rel} data-ask={ask}>
      {icon ? <Icon name={icon} size="sm" /> : null}
      <span>{children}</span>
      <Icon name="right" size="sm" />
    </Link>
  );
}
