"use client";
import { formatUrl } from "next/dist/shared/lib/router/utils/format-url";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { useCorrection, lockScroll, moveIndex, typeahead, useMenu, useSheet } from "@/lib/hooks";
import { YoursLink } from "@/components/tv/client/Follow"; import { type PartyInfo, initials, withBasePath } from "@/lib/client";
import type { PersonView } from "@/lib/view"; import Link from "next/link";

import React, { type AnchorHTMLAttributes, type ButtonHTMLAttributes, type ComponentProps, Fragment, type InputHTMLAttributes, type ReactNode, type Ref, type TextareaHTMLAttributes, useEffect, useId, useState } from "react";
export function PartyTag({ party, size }: { party: PartyInfo; size?: "sm" }) {
  const classes = cx("ptag", party.key, size);
  return <span className={classes}>{party.tag}</span>; }
export function Portrait({ width, height = width, alt = "", loading = "lazy", ...image }: ComponentProps<"img">) {
  return <img {...image} alt={alt} loading={loading} width={width} height={height} />;
}
export function Face({ person, size, eager }: { person: Pick<PersonView, "name" | "photo">; size?: "lg"; eager?: boolean }) {
  const src = person.photo?.small ?? person.photo?.src ?? null; return (<span className={cx("face", size, !src && "noimg")}>
      <span className="ini">{initials(person.name)}</span>{src ? <Portrait src={src} alt="" loading={eager ? "eager" : "lazy"} width={48} /> : null}</span> ); }
export type Crumb = { href?: string; label: string; yours?: boolean };
export function Crumbs({ items }: { items: Crumb[] }) {
  const parent = [...items].reverse().find((item, index) => index > 0 && item.href); return (<nav className="crumbs" aria-label="Breadcrumb">
      {parent?.yours ? (<YoursLink className="crumb-up sm:hidden">← {parent.label}</YoursLink>
      ) : parent?.href ? (<NavigationLink className="crumb-up sm:hidden" href={parent.href}>
          ← {parent.label}</NavigationLink> ) : null}
      <span className="hidden flex-wrap items-center gap-1 sm:flex">{items.map((item, index) => (<Fragment key={`${item.label}-${index}`}>
          {index > 0 ? (<span className="sep" aria-hidden="true">
              /</span> ) : null}
          {index === items.length - 1 || !item.href ? (<span aria-current="page">{item.label}</span> ) : item.yours ? (<YoursLink>{item.label}</YoursLink>
          ) : (<TextLink href={item.href}>{item.label}</TextLink> )}</Fragment> ))}</span></nav> ); }
export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) { return (<div className="empty"><p className="empty-t">{title}</p>{children}
      {action}</div> ); }
export function NextNote({ children, className }: { children: ReactNode; className?: string }) { return (<p className={`next-note${className ? ` ${className}` : ""}`}>
      <span className="eyebrow">Coming next</span><span>{children}</span></p> ); }
export function WonTag() { return <span className="won">Won</span>; }

export type SheetProps = { open: boolean; onClose: () => void; title: string; children: ReactNode; side?: "right" | "top" | "center"; className?: string; };
export function Chevron() { return <svg className="chev" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false"><path d="m4 6 4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>; }
export function usePresence(open: boolean, ms = 120) { const [mounted, setMounted] = useState(open); useEffect(() => { if (open) { setMounted(true); return; } if (matchMedia("(prefers-reduced-motion: reduce)").matches) { setMounted(false); return; } const timer = setTimeout(() => setMounted(false), ms); return () => clearTimeout(timer); }, [open, ms]); return { mounted: open || mounted, state: open ? "open" : "closed" } as const; }
export { lockScroll, moveIndex };
export function SheetTrigger({ label, icon, className, children }: {
  label: string; icon?: IconName; className?: string; children: (api: { open: boolean; setOpen: (v: boolean) => void; }) => ReactNode; }) {
  const [open, setOpen] = useState(false);
  return <><Button className={className} variant={icon ? "icon" : "secondary"} aria-label={label} aria-haspopup="dialog" aria-expanded={open} leadingIcon={icon}
    onClick={() => setOpen(true)} >{label}</Button>{children({ open, setOpen })}</>; }
export function Sheet({ open, onClose, title, children, side = "right", className }: SheetProps) {
  const { id, dialog } = useSheet(open, onClose);
  return <dialog className={cx("ui-sheet", className)} ref={dialog} data-side={side} aria-labelledby={id} onClose={() => { if (open) onClose(); }} onCancel={e => { e.preventDefault(); onClose(); }} onSubmit={e => { if (!e.defaultPrevented) onClose(); }}
    onClick={e => { if (e.target === e.currentTarget || (e.target as HTMLElement).closest("a[href]")) onClose(); }} ><div className="ui-sheet-h"><h2 id={id}>{title}</h2>
      <Button variant="icon" aria-label="Close" leadingIcon="close" onClick={onClose} /></div>
    <div className="ui-sheet-b">{children}</div></dialog>; }

export type TabItem = { id: string; label: ReactNode; panel?: ReactNode; count?: number; disabled?: boolean; };
export type TabsProps = { panelId?: string; label: string; tabs: TabItem[]; value?: string; defaultValue?: string; onChange?: (id: string) => void; variant?: "underline" | "segmented"; size?: "sm" | "md"; idBase?: string; fullWidth?: boolean; };
export function Tabs({ panelId, label, tabs, value, defaultValue, onChange, variant = "underline", size, idBase, fullWidth }: TabsProps) {
  const uid = useId(); const base = idBase ?? uid; const [local, setLocal] = useState(defaultValue);
  const selected = tabs.find(t => t.id === (value ?? local) && !t.disabled) ?? tabs.find(t => !t.disabled);
  const bar = React.useRef<HTMLSpanElement>(null)
  React.useLayoutEffect(() => {
    const indicator = bar.current
    const list = indicator?.parentElement
    const tab = list?.querySelector<HTMLElement>('[aria-selected="true"]')
    if (!indicator || !tab || !list) return
    function measure() {
      if (!indicator || !tab) return
      indicator.style.width = tab.offsetWidth + "px"
      indicator.style.transform = "translateX(" + tab.offsetLeft + "px)"
    }
    measure()
    const observer = new ResizeObserver(measure)
    list.querySelectorAll('[role="tab"]').forEach(node => observer.observe(node))
    return () => observer.disconnect()
  }, [selected?.id, tabs.length])
  function choose(id: string) { setLocal(id); onChange?.(id); }
  return <><div role="tablist" aria-label={label} className={cx("ui-tabs", "ui-tabs--" + variant, fullWidth && "w-full")} data-size={size} >
    {tabs.map((t, i) => <button type="button" key={t.id} className={cx("ui-tab", variant === "segmented" && selected === t && "ui-tabs-ind")} role="tab" id={base + "-tab-" + t.id}
      aria-controls={t.panel != null ? base + "-" + t.id : panelId}
      aria-selected={selected === t} tabIndex={selected === t ? 0 : -1} disabled={t.disabled}
      onClick={() => choose(t.id)}
      onKeyDown={e => {
        const next = moveIndex(e.key, i, tabs.length, "horizontal", tabs.map(t => !!t.disabled));
        if (next === null) return;
        e.preventDefault(); choose(tabs[next].id); document.getElementById(base + "-tab-" + tabs[next].id)?.focus(); }} >{t.label}{t.count != null && <span className="ui-badge">{t.count}</span>}</button>)}
    <span className="ui-tabs-bar" aria-hidden="true" ref={bar}/></div>
    {tabs.map(t => t.panel != null && <section className={selected === t ? "pane-in" : undefined} key={t.id} role="tabpanel" tabIndex={0} id={base + "-" + t.id} aria-labelledby={base + "-tab-" + t.id} hidden={selected !== t} >{t.panel}</section>)}</>; }

export type SelectOption = { value: string; label: string; disabled?: boolean; hint?: string; };
export type SelectProps = { options: SelectOption[]; value?: string; defaultValue?: string; onChange?: (value: string) => void; label: string; hideLabel?: boolean; placeholder?: string;
  id?: string; name?: string; size?: "sm" | "md" | "lg"; disabled?: boolean; error?: string; hint?: string; fullWidth?: boolean; className?: string; };
export function resolveSelected(options: SelectOption[], value?: string) { return options.find(o => o.value === value); }
export function Select({ options, value, defaultValue, onChange, label, hideLabel, placeholder = "Select", id, name, size, disabled, error, hint, fullWidth, className }: SelectProps) {
  const uid = useId(), base = id ?? uid; const blank = !resolveSelected(options, value ?? defaultValue ?? "");
  return <div className={cx("ui-field", className, fullWidth && "w-full")} data-size={size}><label htmlFor={base} className={hideLabel ? "sr" : undefined}>{label}</label>
    <select id={base} name={name} className="ui-select w-full" disabled={disabled} value={value}
      defaultValue={defaultValue} onChange={event => onChange?.(event.target.value)}
      aria-invalid={error ? true : undefined} aria-describedby={describedBy(base, hint, error)}>{blank && <option value="" disabled>{placeholder}</option>}
      {options.map(row => <option disabled={row.disabled} key={row.value} value={row.value}>{row.label}{row.hint && " · " + row.hint}</option>)}</select>
    <Messages id={base} hint={hint} error={error} /></div>; }

export type MenuItem = { kind: "link"; label: string; href: string; icon?: IconName; badge?: string | number; danger?: boolean; current?: boolean; } | {
  kind: "button"; label: string; onSelect: () => void; icon?: IconName; badge?: string | number; danger?: boolean; disabled?: boolean; } | { kind: "divider"; } | {
  kind: "heading"; label: string; };
export type DropdownMenuProps = { label: string; trigger: ReactNode; triggerVariant?: ButtonVariant; size?: "sm" | "md"; triggerClassName?: string; triggerLabel?: string; items?: MenuItem[]; header?: ReactNode; panel?: ReactNode; align?: "start" | "end"; width?: number; current?: boolean; defaultOpen?: boolean; };
export function focusableIndexes(items: MenuItem[]) { return items.flatMap((item, i) => item.kind === "link" || item.kind === "button" && !item.disabled ? [i] : []); }
export function DropdownMenu({ label, trigger, size, triggerLabel, triggerVariant = "ghost", triggerClassName, items = [], header, panel, align = "start", width, current, defaultOpen = false }: DropdownMenuProps) {
  const { id, open, setOpen, root, menu, button, last, close } = useMenu(defaultOpen, !!panel); const presence = usePresence(open);
  const enabled = focusableIndexes(items);
  return <div className="ui-menu-wrap" ref={root} onKeyDown={e => {
      if (e.key === "Escape" && open) { e.preventDefault(); e.stopPropagation(); close(); }
      if (e.key === "Tab" && open && !panel) setTimeout(() => setOpen(false), 0);
    }} onBlur={e => { if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false); }} >
    <Button ref={button} variant={triggerVariant} size={size} aria-label={triggerLabel ?? label} className={triggerClassName}
      aria-current={current ? "page" : undefined} aria-expanded={open} aria-controls={id} aria-haspopup={panel ? "dialog" : "menu"} onClick={() => { last.current = false; setOpen(!open); }} onKeyDown={e => {
        if (["ArrowUp", "ArrowDown"].includes(e.key)) { e.preventDefault(); last.current = e.key === "ArrowUp"; setOpen(true); } }} >{trigger}</Button>
    {presence.mounted && <div role={panel ? "dialog" : "menu"} data-state={presence.state} inert={!open} aria-label={label} onClick={e => { if (panel && (e.target as HTMLElement).closest("a[href]")) close(); }} id={id} ref={menu} tabIndex={-1} data-align={align} style={{ width }} className="ui-menu"
      onKeyDown={e => {
        if (panel) return;
        const target = e.target as HTMLElement;
        if (e.key === " " && target.matches("a[role=menuitem]")) { e.preventDefault(); target.click(); return; }
        const i = Number(target.dataset.index ?? -1);
        const next = moveIndex(e.key, i, items.length, "vertical", items.map((_, j) => !enabled.includes(j))) ?? (e.key.length === 1 ? typeahead(items.map((item, j) => enabled.includes(j) && "label" in item ? item.label : ""), e.key, i) : null);
        if (next !== null) { e.preventDefault(); document.getElementById(id + next)?.focus(); } }} >{header}{panel ?? items.map((item, i) => {
        if (item.kind === "divider") return <div key={i} role="separator" className="ui-menu-sep" />;
        if (item.kind === "heading") return <div key={i} role="presentation" className="ui-menu-h">{item.label}</div>;
        const props = { role: "menuitem", tabIndex: -1, id: id + i, "data-index": i, className: cx("ui-menu-item", item.danger && "is-danger") };
        const content = <>{item.icon && <Icon name={item.icon} />}{item.label}{item.badge != null && <span className="ui-badge">{item.badge}</span>}</>;
        return item.kind === "link" ? <NavigationLink key={i} {...props} href={item.href}
          aria-current={item.current ? "page" : undefined}
          onClick={close}>{content}</NavigationLink> : <button key={i} {...props} type="button" disabled={item.disabled} onClick={() => { close(); item.onSelect(); }} >{content}</button>;
      })}</div>}</div>; }

export type ChipProps = { children: ReactNode; active?: boolean; count?: number; icon?: IconName; href?: string; onClick?: () => void; onRemove?: () => void; removeLabel?: string; size?: "sm" | "md"; disabled?: boolean; };
export function Chip({ children, active, count, icon, href, onRemove, removeLabel, size = "sm", className, ...props }: ChipProps & { className?: string; }) {
  const body = <>{children}{count != null && <span className="ui-chip-n">{count}</span>}</>;
  const common = { ...props, size, leadingIcon: icon, className: cx("ui-chip", className) };
  return <>{href ? <Button {...common} href={href}
    aria-current={active ? "page" : undefined}>{body}</Button> : <Button {...common} aria-pressed={active}>{body}</Button>}{onRemove && <Button variant="icon" size="sm" disabled={props.disabled} leadingIcon="close" aria-label={removeLabel ?? (typeof children === "string" ? "Remove " + children : "Remove")}
    onClick={onRemove} />}</>; }
export function ChipGroup({ label, children, wrap = true }: { label: string; children: ReactNode; wrap?: boolean; }) {
  return <div role="group" aria-label={label} className={cx("ui-chips", !wrap && "flex-nowrap")}>{children}</div>; }

export function TextLink({ external, className, children, href, ...props }: ComponentProps<"a"> & { href: string; external?: boolean }) {
  const style = cx("text-link", className); return external
    ? <a {...props} className={style} href={href} target="_blank" rel="noopener noreferrer">{children}{"\u00a0"}<span aria-hidden="true">↗</span><span className="sr"> (opens in new tab)</span></a>
    : <NavigationLink {...props} className={style} href={href}>{children}</NavigationLink>; }
const prefetched = new Set<string>();

export function shouldPrefetch(href: string): boolean {
  const connection = typeof navigator === "undefined" ? undefined :
    (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  return !!href && !/^(#|mailto:|tel:|https?:|[/]api[/]|[/][/])/i.test(href) && !connection?.saveData;
}

export function __resetPrefetchCache() {
  prefetched.clear();
}

export function NavigationLink(props: ComponentProps<typeof Link>) {
  return <IntentLink {...props} />;
}

function IntentLink({ href, prefetch, onMouseEnter, onFocus, onTouchStart, ...rest }: ComponentProps<typeof Link>) {
  const router = React.useContext(AppRouterContext);
  function warm() {
    const path = typeof href === "string" ? href : formatUrl(href);
    if (router && shouldPrefetch(path) && !prefetched.has(path)) {
      prefetched.add(path);
      router.prefetch(path);
    }
  }
  return <Link {...rest} href={href} prefetch={prefetch === true}
    onMouseEnter={event => { warm(); onMouseEnter?.(event); }}
    onFocus={event => { warm(); onFocus?.(event); }}
    onTouchStart={event => { warm(); onTouchStart?.(event); }} />;
}
export function DocumentLink(props: ComponentProps<"a">) { return <a {...props} />; }

export function CorrectionForm({ source, raceId, candidateId }: { source: string | null; raceId?: string; candidateId?: string }) {
  const { pending, submit, status } = useCorrection(source, raceId, candidateId);
  return (<form className="card space-y-4 mt-6" method="post" action={withBasePath("/api/corrections")} aria-label="Report an error" onSubmit={submit}>
      <div className="hp" aria-hidden="true"><Input label="Website" hideLabel type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" /></div>
      <Textarea label="What needs correcting?" name="note" rows={4} required maxLength={source ? Math.max(1, 2000 - (source.length + 2)) : 2000} />
      <Button variant="primary" type="submit" loading={pending}>Send correction</Button><p role="status">{status}</p></form> ); }

export function cx(...parts: Array<string | false | null | undefined>): string { return parts.filter(Boolean).join(" "); }

import paths from "../../data/icons.json";
export type IconName = keyof typeof paths;
export function Icon({ name, size, className }: { name: IconName; size?: "xs" | "sm" | "lg"; className?: string }) {
  const classes = cx("ic", size, className);
  return (<svg className={classes} viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d={paths[name]} /></svg> ); }

type FieldBase = { label: string; hideLabel?: boolean; hint?: string; error?: string; size?: "sm" | "md" | "lg"; fullWidth?: boolean; };
export type InputProps = FieldBase & Omit<InputHTMLAttributes<HTMLInputElement>, "size"> & { leadingIcon?: IconName; trailingSlot?: ReactNode; clearable?: boolean; onClear?: () => void; };
export type TextareaProps = FieldBase & TextareaHTMLAttributes<HTMLTextAreaElement>;
export function describedBy(id: string, hint?: string, error?: string) { return cx(hint && id + "-hint", error && id + "-error") || undefined; }
export function Messages({ id, hint, error }: { id: string; hint?: string; error?: string; }) {
  return <>{hint && <p id={id + "-hint"} className="ui-hint">{hint}</p>}{error && <p id={id + "-error"} role="alert" className="ui-error"><Icon name="warn" />{error}</p>}</>; }
function useField(id?: string, hint?: string, error?: string, description?: string) {
  const uid = useId(); id ??= uid;
  return { id, "aria-invalid": error ? true : undefined, "aria-describedby": cx(description, describedBy(id, hint, error)) || undefined }; }
function Field({ label, hideLabel, hint, error, size, fullWidth, id, children }: FieldBase & { id: string; children: ReactNode }) {
  return <div className={cx("ui-field", fullWidth && "w-full")} data-invalid={error || undefined} data-size={size}>
    <label className={hideLabel ? "sr" : undefined} htmlFor={id}>{label}</label><div className="ui-input-wrap">{children}</div>
    <Messages id={id} hint={hint} error={error} /></div>;
}
export function Input({ label, hideLabel, hint, error, size, fullWidth, leadingIcon, trailingSlot, clearable, onClear, className, onChange, ...props }: InputProps & {
  ref?: Ref<HTMLInputElement>; }) {
  const field = useField(props.id, hint, error, props["aria-describedby"]); const [mirror, setMirror] = useState(props.defaultValue);
  if (props.type === "hidden") return <input {...props} />;
  return <Field {...{ label, hideLabel, hint, error, size, fullWidth }} id={field.id}>{leadingIcon && <Icon name={leadingIcon} />}
      <input {...props} {...field}
        aria-invalid={field["aria-invalid"] ?? props["aria-invalid"]} className={cx("ui-input", className)} onChange={event => { if (clearable) setMirror(event.target.value); onChange?.(event); }} />
      {clearable && String(props.value ?? mirror ?? "") !== "" && <Button variant="icon" size="sm" leadingIcon="close" aria-label="Clear" disabled={props.disabled || props.readOnly} onClick={event => {
          const input = event.currentTarget.parentElement!.querySelector("input")!;
          if (onClear) onClear(); else { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, "");
            input.dispatchEvent(new Event("input", { bubbles: true })); }
          setMirror(""); input.focus(); }} />}
      {trailingSlot}</Field>; }
export function Textarea({ label, hideLabel, hint, error, size, fullWidth, className, ...props }: TextareaProps & { ref?: Ref<HTMLTextAreaElement>; }) {
  const field = useField(props.id, hint, error, props["aria-describedby"]);
  return <Field {...{ label, hideLabel, hint, error, size, fullWidth }} id={field.id}>
      <textarea {...props} {...field} aria-invalid={field["aria-invalid"] ?? props["aria-invalid"]} className={cx("ui-input ui-textarea", className)} /></Field>; }


export type ButtonVariant = "primary" | "secondary" | "ghost" | "icon";
export type ButtonSize = "sm" | "md" | "lg";
type Common = ({ variant: ButtonVariant; "aria-label": string; } | { variant?: Exclude<ButtonVariant, "icon">;
}) & { variant?: ButtonVariant; size?: ButtonSize; loading?: boolean; fullWidth?: boolean; leadingIcon?: IconName; trailingIcon?: IconName; className?: string; children?: ReactNode; };
export type ButtonProps = (Common & ButtonHTMLAttributes<HTMLButtonElement> & { href?: undefined; ref?: Ref<HTMLButtonElement>; }) | (Common & AnchorHTMLAttributes<HTMLAnchorElement> & {
  ref?: Ref<HTMLAnchorElement>; href: string; external?: boolean; reloadDocument?: boolean; disabled?: boolean; });
export function buttonClass(o: Pick<Common, "variant" | "size" | "fullWidth" | "loading" | "className">): string {
  return cx("ui-btn", `ui-btn--${o.variant ?? "secondary"}`, `ui-btn--${o.size ?? "md"}`, o.fullWidth && "ui-btn--full", o.loading && "is-loading", o.className); }
export function Button({ variant, size, fullWidth, className, loading, leadingIcon, trailingIcon, children, disabled, ...rest }: ButtonProps) {
  const attrs = { className: buttonClass({ variant, size, fullWidth, className, loading }), "aria-busy": loading || undefined };
  const content = <>{loading ? <span className="ui-spinner" aria-hidden="true" /> : leadingIcon && <Icon name={leadingIcon} />}{variant === "icon" && leadingIcon ? null : children}{variant !== "icon" && trailingIcon && <Icon name={trailingIcon} />}</>;
  if (rest.href === undefined) return <button type="button" {...rest} {...attrs} disabled={disabled || loading}>{content}</button>;
  const { external, reloadDocument, href, ...link } = rest;
  if (disabled || loading) return <a {...link} {...attrs} onClick={undefined} aria-disabled tabIndex={-1}>{content}</a>;
  if (!reloadDocument && !external && /^(?:\/(?!\/)|#|\?)/.test(href)) return <NavigationLink {...link} {...attrs} href={href}>{content}</NavigationLink>;
  return <a {...link} {...attrs} href={href} {...external && { target: "_blank", rel: "noopener noreferrer" }}>{content}{external && <Icon name="ext" />}</a>; }

export function FilterSelect({ all, options, ...props }: SelectProps & { all?: string }) {
  return <div className="field"><Select {...props} options={all ? [{ value: "", label: all }, ...options] : options} /></div>;
}
