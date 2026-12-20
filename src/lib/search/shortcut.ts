export function isSearchShortcut(e: Pick<KeyboardEvent, "key" | "metaKey" | "ctrlKey" | "target">) {
  if (e.ctrlKey || e.metaKey) return e.key.toLowerCase() === "k";
  const target = e.target as HTMLElement | null;
  return (
    e.key === "/" &&
    !target?.isContentEditable &&
    !["INPUT", "SELECT", "TEXTAREA"].includes(target?.tagName ?? "")
  );
}
