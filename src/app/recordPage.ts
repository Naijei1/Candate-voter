import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactElement } from "react";

export function recordPage<K extends string, T>(key: K, ids: () => string[], lookup: (id: string) => T | null | undefined,
  missing: string, metadata: (record: T) => Metadata, render: (record: T) => ReactElement) {
  type Props = { params: Promise<Record<K, string>> };
  return {
    generateStaticParams: () => ids().map(id => ({ [key]: id } as Record<K, string>)),
    async generateMetadata({ params }: Props) {
      const record = lookup((await params)[key]);
      return record ? metadata(record) : { title: missing };
    },
    async Page({ params }: Props) {
      const record = lookup((await params)[key]);
      return record ? render(record) : notFound();
    }
  };
}
