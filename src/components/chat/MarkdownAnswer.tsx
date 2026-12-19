"use client";
import React, { useEffect, useState, type ReactNode } from "react";
import { ExtLink } from "../tv/ExtLink";
import { NavigationLink as Link } from "@/components/ui/TextLink";
import { basePathFromEnv } from "@/lib/base-path";
import { citationLink, type ChatSource, displayText, parseMarkdown, type InlineNode } from "@/lib/chat/browser";
export function MarkdownAnswer({ markdown, sources = [] }: { markdown: string; sources?: ChatSource[] }) {
  const [origin, setOrigin] = useState<string>();
  useEffect(() => setOrigin(window.location.origin), []);
  const blocks = parseMarkdown(displayText(markdown), { origin, basePath: basePathFromEnv() });
  if (blocks.length === 0) return null;
  return (<div className="space-y-2">
      {blocks.map((block, index) => {
        if (block.type === "h") {
          const Tag = block.level === 1 ? "h2" : block.level === 2 ? "h3" : "h4";
          return (<Tag key={index} className="font-semibold tracking-tight">
              <Inlines sources={sources} nodes={block.inlines} /></Tag> ); }
        if (block.type === "ul" || block.type === "ol") {
          const Tag = block.type; return (<Tag key={index} className={`${block.type === "ol" ? "list-decimal" : "list-disc"} space-y-1 pl-5`} >
              {block.items.map((item, itemIndex) => (<li key={itemIndex}>
                  <Inlines sources={sources} nodes={item} /></li> ))}</Tag> ); }
        return (<p key={index}>
            {block.lines.map((line, lineIndex) => (<span key={lineIndex}>
                {lineIndex > 0 ? <br /> : null}
                <Inlines sources={sources} nodes={line} /></span> ))}</p> ); })}</div> ); }
function Inlines({ nodes, sources }: { nodes: InlineNode[]; sources: ChatSource[] }): ReactNode { return nodes.map((node, index) => {
    if (node.type === "text") return node.text.split(/(\[S\d+\])/g).map((part, i) => {
      const source = i % 2 && sources[Number(part.slice(2, -1)) - 1]; const link = source && citationLink(source.url);
      if (!link || !source) return part;
      const Badge = link.external ? ExtLink : Link;
      return <Badge key={i} href={link.href} className="citation">{part}</Badge>; });
    const children = <Inlines sources={node.type === "link" ? [] : sources} nodes={node.children} />;
    if (node.type === "bold") return <strong key={index} className="font-semibold">{children}</strong>;
    const Anchor = node.external ? ExtLink : Link; const hit = sources.findIndex(source => source.url === node.href);
    return hit < 0 ? <Anchor key={index} href={node.href}>{children}</Anchor> : <Anchor key={index} href={node.href} className="citation">[S{hit + 1}]</Anchor>;
  }); }
