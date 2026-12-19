import { DataTable } from "@/components/page/DataTable";
import { PageShell } from "@/components/page/PageShell";
import { Section } from "@/components/page/Section";
import { pageMeta } from "@/lib/core/meta";
import Link from "next/link";
import film from "../../../data/ky-hero-film.json";
import { NextNote } from "@/components/ui/Guide";
import { ExtLink } from "@/components/tv/ExtLink";

export const metadata = pageMeta({ title: "Podcast & Videos", path: "/videos" });

export default function VideosPage() {
  return (
    <PageShell
      title={<>Podcast &amp; Videos</>}
      lede={<>No episodes have been published yet. When they are, they will be listed here first. Until then, the <Link href="/news">News Feed</Link> has the latest statements and reporting.</>}
    >
      <NextNote>THE VOTE podcast and video updates.</NextNote>
      <Section headingId="h-film" title="Footage in our opening film">
        <p className="sec-sub text-(--text-muted) [@media(min-width:761px)]:text-[16px] text-(--ink-2) mt-[6px] max-w-[64ch]">Public domain and Creative Commons clips, credited to their makers.</p>
        <DataTable
          rows={film}
          keyOf={clip => clip.sourceUrl}
          cols={[
            { label: "Clip", rowHeader: true, render: clip => <ExtLink href={clip.sourceUrl} icon>{clip.title}</ExtLink> },
            { label: "Made by", render: clip => clip.author },
            { label: "License", render: clip => clip.license },
          ]}
        />
      </Section>
    </PageShell>
  );
}
