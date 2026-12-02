/**
 * Amazon Nova writes `<thinking>…</thinking>` text beside tool calls and
 * sometimes before its answer. Visitors never see it. An opening tag with no
 * close drops everything after it, so a cut-off thought cannot leak.
 */
export function stripThinking(text: string): string {
  return text
    .replace(/<thinking\b[^>]*>[\s\S]*?<\/thinking\s*>/gi, "")
    .replace(/<thinking\b[^>]*>[\s\S]*$/i, "")
    .replace(/<\/thinking\s*>/gi, "")
    .replace(/<\/?response\s*>/gi, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
