import type { Metadata } from "next";
import Link from "next/link";
import film from "../../../data/ky-hero-film.json";
import { ExtLink } from "@/components/tv/ExtLink";

export const metadata: Metadata = { alternates: { canonical: "/videos" }, title: "Podcast & Videos" };

export default function VideosPage() {
  return (
    <div className="wrap page-root">
      <h1 className="t-h1 pt">Podcast &amp; Videos</h1>
      <div className="empty-block vid-soon">
        <p className="empty-t">
          <span className="soon">Coming next</span> THE VOTE podcast and video updates.
        </p>
        <p>No episodes have been published yet. When they are, they will be listed here first.</p>
        <p>
          <Link href="/news">Read the News Feed</Link>
        </p>
      </div>
      <h2 className="sec-t sec">Footage in our opening film</h2>
      <p className="sec-sub">Public domain and Creative Commons clips, credited to their makers.</p>
      <ul className="vid-l" role="list">
        {film.map((clip) => (
          <li key={clip.sourceUrl}>
            <ExtLink href={clip.sourceUrl} icon>
              {clip.title}
            </ExtLink>
            <span>
              {clip.author} · {clip.license}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
