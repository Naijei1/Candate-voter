"use client";

import React, { InputHTMLAttributes, TextareaHTMLAttributes, ReactNode, useState, useId, Ref } from "react";
import { Icon, type IconName } from "./Icon";
import { Button } from "./Button";
import { cx } from "./cx";
type FieldBase = {
  label: string;
  hideLabel?: boolean;
  hint?: string;
  error?: string;
  size?: "sm" | "md" | "lg";
  fullWidth?: boolean;
};
export type InputProps = FieldBase & Omit<InputHTMLAttributes<HTMLInputElement>, "size"> & {
  leadingIcon?: IconName;
  trailingSlot?: ReactNode;
  clearable?: boolean;
  onClear?: () => void;
};
export type TextareaProps = FieldBase & TextareaHTMLAttributes<HTMLTextAreaElement> & {
  autoGrow?: boolean;
};
export function describedBy(id: string, hint?: string, error?: string) {
  return cx(hint && id + "-hint", error && id + "-error") || undefined;
}
export function Messages({
  id,
  hint,
  error
}: {
  id: string;
  hint?: string;
  error?: string;
}) {
  return <>{hint && <p id={id + "-hint"} className="ui-hint">{hint}</p>}{error && <p id={id + "-error"} role="alert" className="ui-error"><Icon name="warn" />{error}</p>}</>;
}
function useField(id?: string, hint?: string, error?: string, description?: string) {
  const uid = useId();
  id ??= uid;
  return {
    id,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": cx(description, describedBy(id, hint, error)) || undefined
  };
}
export function Input({
  label,
  hideLabel,
  hint,
  error,
  size,
  fullWidth,
  leadingIcon,
  trailingSlot,
  clearable,
  onClear,
  className,
  onChange,
  ...props
}: InputProps & {
  ref?: Ref<HTMLInputElement>;
}) {
  const field = useField(props.id, hint, error, props["aria-describedby"]);
  const [mirror, setMirror] = useState(props.defaultValue);
  if (props.type === "hidden") return <input {...props} />;
  return <div className={cx("ui-field", fullWidth && "w-full")} data-invalid={error || undefined} data-size={size}>
    <label className={hideLabel ? "sr" : undefined} htmlFor={field.id}>{label}</label>
    <div className="ui-input-wrap">{leadingIcon && <Icon name={leadingIcon} />}
      <input
        {...props}
        {...field}
        aria-invalid={field["aria-invalid"] ?? props["aria-invalid"]}
        className={cx("ui-input", className)}
        onChange={event => {
          if (clearable) setMirror(event.target.value);
          onChange?.(event);
        }}
      />
      {clearable && String(props.value ?? mirror ?? "") !== "" && <Button
        variant="icon"
        size="sm"
        leadingIcon="close"
        aria-label="Clear"
        disabled={props.disabled || props.readOnly}
        onClick={event => {
          const input = event.currentTarget.parentElement!.querySelector("input")!;
          if (onClear) onClear(); else {
            Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, "");
            input.dispatchEvent(new Event("input", {
              bubbles: true
            }));
          }
          setMirror("");
          input.focus();
        }}
      />}
      {trailingSlot}
    </div>
    <Messages {...field} hint={hint} error={error} />
  </div>;
}
export function Textarea({
  label,
  hideLabel,
  hint,
  error,
  size,
  fullWidth,
  autoGrow,
  className,
  onInput,
  ...props
}: TextareaProps & {
  ref?: Ref<HTMLTextAreaElement>;
}) {
  const field = useField(props.id, hint, error, props["aria-describedby"]);
  return <div className={cx("ui-field", fullWidth && "w-full")} data-invalid={error || undefined} data-size={size}>
    <label className={hideLabel ? "sr" : undefined} htmlFor={field.id}>{label}</label>
    <div className="ui-input-wrap">
      <textarea
        {...props}
        {...field}
        aria-invalid={field["aria-invalid"] ?? props["aria-invalid"]}
        className={cx("ui-input ui-textarea", className)}
        onInput={e => {
          if (autoGrow) {
            const el = e.currentTarget;
            el.style.height = "auto";
            el.style.height = el.scrollHeight + "px";
          }
          onInput?.(e);
        }}
      />
    </div>
    <Messages {...field} hint={hint} error={error} />
  </div>;
}
