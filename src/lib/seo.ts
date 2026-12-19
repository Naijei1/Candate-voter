import type { Metadata } from "next";

export function buildMetadata(title: string, canonical: string, options: Metadata = {}): Metadata {
  return { ...options, title, alternates: { ...options.alternates, canonical } };
}
