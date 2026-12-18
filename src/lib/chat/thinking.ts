export function stripThinking(text: string): string {
  return text
    .replace(/<thinking\b[^>]*>[\s\S]*?<\/thinking\s*>/gi, "")
    .replace(/<thinking\b[^>]*>[\s\S]*$/i, "")
    .replace(/<\/thinking\s*>/gi, "")
    .replace(/<\/?response\s*>/gi, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
