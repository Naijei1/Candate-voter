import React, { ReactNode } from "react";
import { type IconName } from "./Icon";
import { Button } from "./Button";
import { cx } from "./cx";
export type ChipProps = {
  children: ReactNode;
  active?: boolean;
  count?: number;
  icon?: IconName;
  href?: string;
  onClick?: () => void;
  onRemove?: () => void;
  removeLabel?: string;
  size?: "sm" | "md";
  disabled?: boolean;
};
export function Chip({
  children,
  active,
  count,
  icon,
  href,
  onRemove,
  removeLabel,
  size = "sm",
  className,
  ...props
}: ChipProps & {
  className?: string;
}) {
  const body = <>{children}{count != null && <span className="ui-chip-n">{count}</span>}</>;
  const common = {
    ...props,
    size,
    leadingIcon: icon,
    className: cx("ui-chip", className)
  };
  return <>{href ? <Button {...common} href={href} aria-current={active ? "page" : undefined}>{body}</Button> : <Button {...common} aria-pressed={active}>{body}</Button>}{onRemove && <Button
    variant="icon"
    size="sm"
    disabled={props.disabled}
    leadingIcon="close"
    aria-label={removeLabel ?? (typeof children === "string" ? "Remove " + children : "Remove")}
    onClick={onRemove}
  />}</>;
}
export function ChipGroup({
  label,
  children,
  wrap = true
}: {
  label: string;
  children: ReactNode;
  wrap?: boolean;
}) {
  return <div role="group" aria-label={label} className={cx("ui-chips", !wrap && "flex-nowrap")}>{children}</div>;
}
