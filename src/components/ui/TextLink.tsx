import React, { type ComponentProps } from "react";
import Link from "next/link";
import { cx } from "./cx";

export function TextLink({ external, className, children, href, ...props }: ComponentProps<"a"> & { href: string; external?: boolean }) {
  const style = cx("text-(--link) underline underline-offset-4 decoration-1 hover:text-(--text) hover:decoration-2", className);
  return external
    ? <a {...props} className={style} href={href} target="_blank" rel="noopener noreferrer">{children} <span aria-hidden="true">↗</span><span className="sr"> (opens in new tab)</span></a>
    : <Link {...props} className={style} href={href}>{children}</Link>;
}

export function NavigationLink(props: ComponentProps<typeof Link>) {
  return <Link {...props} />;
}

export function DocumentLink(props: ComponentProps<"a">) {
  return <a {...props} />;
}
