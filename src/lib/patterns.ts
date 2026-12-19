export { default as patterns } from "../../data/chat-patterns.json";
export const compilePattern = ({ source, flags }: { source: string; flags: string }) => new RegExp(source, flags);
export function compilePatterns<K extends string>(patterns: Record<K, Parameters<typeof compilePattern>[0]>) {
  return Object.fromEntries(Object.entries<Parameters<typeof compilePattern>[0]>(patterns).map(([key, rule]) => [key, compilePattern(rule)])) as Record<K, RegExp>;
}
