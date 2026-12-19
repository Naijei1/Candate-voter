import type { ChatSource } from "./types";

export function citationIds(sources: ChatSource[], rows: ChatSource[]) {
  return rows.map(row => {
    let index = sources.findIndex(s => s.url === row.url);
    if (index < 0) index = sources.push(row) - 1;
    return { id: `[S${index + 1}]`, title: row.title };
  });
}

export function resolveCitations(text: string, sources: readonly ChatSource[], root = "") {
  const links = sources.map(source => ({
    ...source,
    url: root && source.url.startsWith(root + "/") ? source.url.slice(root.length) : source.url,
  }));
  const cited = new Set<number>();
  const markdown = text.replace(/\[S(\d+)\]/g, (_, n) => {
    cited.add(Number(n) - 1);
    const source = links[Number(n) - 1];
    return source ? `[${source.title.replace(/[\[\]]/g, "")}](${source.url})` : "";
  });
  const unique = [...new Map(links.filter((_, i) => !cited.size || cited.has(i)).map(s => [s.url, s])).values()];
  unique.sort((a, b) => Number(b.url.startsWith("/")) - Number(a.url.startsWith("/")));
  return { markdown: markdown.trim(), sources: unique };
}

export function completeLines(text: string) {
  const lines = text.trimEnd().split("\n");
  const last = lines.at(-1) ?? "";
  if (/https?:\/\/[^\s)]*$/.test(last) || !/(?:[.!?)]|\[S\d+\])$/.test(last)) {
    lines.pop();
    const sentence = last.match(/^.*[.!?](?=\s)/)?.[0];
    if (sentence && !/https?:\/\/[^\s)]*$/.test(sentence)) lines.push(sentence);
  }
  return lines.join("\n").trimEnd();
}
