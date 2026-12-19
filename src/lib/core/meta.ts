import type { Metadata } from "next";

export function pageMeta({ path, ...metadata }: Metadata & { path: string }): Metadata {
  return { ...metadata, alternates: { ...metadata.alternates, canonical: path } };
}
