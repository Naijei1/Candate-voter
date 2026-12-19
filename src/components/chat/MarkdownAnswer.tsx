"use client";

import React, { useEffect, useState, type ReactNode } from "react";
import { ExtLink } from "../tv/ExtLink";
import { NavigationLink as Link } from "@/components/ui/TextLink";
import { basePathFromEnv } from "@/lib/base-path";
import { displayText, parseMarkdown, type InlineNode } from "@/lib/chat/browser";

export function MarkdownAnswer({ markdown }: { markdown: string }) {
  const [origin, setOrigin] = useState<string>();
  useEffect(() => setOrigin(window.location.origin), []);
  const blocks = parseMarkdown(displayText(markdown), { origin, basePath: basePathFromEnv() });
  if (blocks.length === 0) return null;

  return (
    <div className="space-y-2">
      {blocks.map((block, index) => {
        if (block.type === "h") {
          const Tag = block.level === 1 ? "h2" : block.level === 2 ? "h3" : "h4";
          return (
            <Tag key={index} className="font-semibold tracking-tight">
              <Inlines nodes={block.inlines} />
            </Tag>
          );
        }
        if (block.type === "ul" || block.type === "ol") {
          const Tag = block.type;
          return (
            <Tag
              key={index}
              className={`${block.type === "ol" ? "list-decimal" : "list-disc"} space-y-1 pl-5`}
            >
              {block.items.map((item, itemIndex) => (
                <li key={itemIndex}>
                  <Inlines nodes={item} />
                </li>
              ))}
            </Tag>
          );
        }
        return (
          <p key={index}>
            {block.lines.map((line, lineIndex) => (
              <span key={lineIndex}>
                {lineIndex > 0 ? <br /> : null}
                <Inlines nodes={line} />
              </span>
            ))}
          </p>
        );
      })}
    </div>
  );
}

function Inlines({ nodes }: { nodes: InlineNode[] }): ReactNode {
  return nodes.map((node, index) => {
    if (node.type === "text") return node.text;
    const children = <Inlines nodes={node.children} />;
    if (node.type === "bold") return <strong key={index} className="font-semibold">{children}</strong>;
    const Anchor = node.external ? ExtLink : Link;
    const className = "underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";
    return <Anchor key={index} href={node.href} className={className}>{children}</Anchor>;
  });
}
