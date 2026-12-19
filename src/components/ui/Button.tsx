import React, { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode, Ref } from "react";
import { Icon, type IconName } from "./Icon";
import Link from "next/link";
import { cx } from "./cx";
export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "icon";
export type ButtonSize = "sm" | "md" | "lg";
type Common = ({
  variant: ButtonVariant;
  "aria-label": string;
} | {
  variant?: Exclude<ButtonVariant, "icon">;
}) & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  fullWidth?: boolean;
  leadingIcon?: IconName;
  trailingIcon?: IconName;
  className?: string;
  children?: ReactNode;
};
export type ButtonProps = (Common & ButtonHTMLAttributes<HTMLButtonElement> & {
  href?: undefined;
  ref?: Ref<HTMLButtonElement>;
}) | (Common & AnchorHTMLAttributes<HTMLAnchorElement> & {
  ref?: Ref<HTMLAnchorElement>;
  href: string;
  external?: boolean;
  reloadDocument?: boolean;
  disabled?: boolean;
});
export function buttonClass(o: Pick<Common, "variant" | "size" | "fullWidth" | "loading" | "className">): string {
  return cx("ui-btn", `ui-btn--${o.variant ?? "secondary"}`, `ui-btn--${o.size ?? "md"}`, o.fullWidth && "ui-btn--full", o.loading && "is-loading", o.className);
}
export function Button({
  variant,
  size,
  fullWidth,
  className,
  loading,
  leadingIcon,
  trailingIcon,
  children,
  disabled,
  ...rest
}: ButtonProps) {
  const attrs = {
    className: buttonClass({
      variant,
      size,
      fullWidth,
      className,
      loading
    }),
    "aria-busy": loading || undefined
  };
  const content = <>{loading ? <span className="ui-spinner" aria-hidden="true" /> : leadingIcon && <Icon name={leadingIcon} />}{variant === "icon" && leadingIcon ? null : children}{variant !== "icon" && trailingIcon && <Icon name={trailingIcon} />}</>;
  if (rest.href === undefined) return <button type="button" {...rest} {...attrs} disabled={disabled || loading}>{content}</button>;
  const {
    external,
    reloadDocument,
    href,
    ...link
  } = rest;
  if (disabled || loading) return <a {...link} {...attrs} onClick={undefined} aria-disabled tabIndex={-1}>{content}</a>;
  if (!reloadDocument && !external && /^(?:\/(?!\/)|#|\?)/.test(href)) return <Link {...link} {...attrs} href={href}>{content}</Link>;
  return <a {...link} {...attrs} href={href} {...external && {
    target: "_blank",
    rel: "noopener noreferrer"
  }}>{content}{external && <Icon name="ext" />}
  </a>;
}
