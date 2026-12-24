import { type ChatSource, type InlineNode, parseMarkdown } from "@/lib/client";

type Block = ReturnType<typeof parseMarkdown>[number];
const MARKS = /^\s*(?:\[S\d+\][\s,;.]*)+$/;
const FILLER = /^[\s,;.]*$/;

function isCite(node: InlineNode, sources: ChatSource[]): boolean {
  if (node.type === "text") return MARKS.test(node.text);
  if (node.type === "link" && !node.external && sources.some(source => source.url === node.href)) return true;
  return node.children.length > 0 && node.children.every(child => isCite(child, sources));
}

function onlyCites(nodes: InlineNode[], sources: ChatSource[]): boolean {
  const rest = nodes.filter(node => node.type !== "text" || !FILLER.test(node.text));
  return rest.length > 0 && rest.every(node => isCite(node, sources));
}

function join(a: InlineNode[], b: InlineNode[]): InlineNode[] {
  if (!a.length) return b;
  return b.length ? [...a, { type: "text", text: " " }, ...b] : a;
}

function fold(lines: InlineNode[][], sources: ChatSource[]) {
  const kept: InlineNode[][] = [];
  let loose: InlineNode[] = [];
  for (const line of lines) {
    if (!onlyCites(line, sources)) { kept.push(join(line, loose)); loose = []; }
    else if (kept.length) kept.push(join(kept.pop() ?? [], line));
    else loose = join(loose, line);
  }
  return { kept, loose };
}

export function attachCitations(blocks: Block[], sources: ChatSource[]): Block[] {
  const out: Block[] = [];
  let held: InlineNode[] = [];
  const place = (nodes: InlineNode[]) => {
    const prior = out.at(-1);
    if (prior?.type !== "p") { out.push({ type: "p", lines: [nodes] }); return; }
    out[out.length - 1] = { ...prior, lines: [...prior.lines.slice(0, -1), join(prior.lines.at(-1) ?? [], nodes)] };
  };
  for (const block of blocks) {
    const lines = block.type === "h" ? [block.inlines] : block.type === "p" ? block.lines : block.items;
    const { kept, loose } = fold(lines, sources);
    if (!kept.length) {
      const prior = out.at(-1);
      if (block.type !== "h" && prior && prior.type !== "h") place(loose);
      else held = join(held, loose);
      continue;
    }
    out.push(block.type === "h" ? block : block.type === "p" ? { ...block, lines: kept } : { ...block, items: kept });
    if (held.length && block.type !== "h") { place(held); held = []; }
  }
  if (held.length) out.push({ type: "p", lines: [held] });
  return out;
}
