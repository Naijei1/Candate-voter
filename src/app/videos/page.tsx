import type { Metadata } from "next";
import Link from "next/link";
import film from "../../../data/ky-hero-film.json";
import { NextNote } from "@/components/tv/bits";
import { ExtLink } from "@/components/tv/ExtLink";

export const metadata: Metadata = { alternates: { canonical: "/videos" }, title: "Podcast & Videos" };

export default function VideosPage() {
  return (
    <div className="wrap page-root">
      <h1 className="t-h1 pt">Podcast &amp; Videos</h1>
      <p className="lede">
        No episodes have been published yet. When they are, they will be listed here first. Until then, the <Link href="/news">News Feed</Link> has the latest statements and reporting.
      </p>
      <NextNote>THE VOTE podcast and video updates.</NextNote>
      <section className="sec" aria-labelledby="h-film">
        <h2 id="h-film" className="sec-t">
          Footage in our opening film
        </h2>
        <p className="sec-sub">Public domain and Creative Commons clips, credited to their makers.</p>
        <table className="rtab vid-t">
          <thead>
            <tr>
              <th scope="col">Clip</th>
              <th scope="col">Made by</th>
              <th scope="col">License</th>
            </tr>
          </thead>
          <tbody>
            {film.map((clip) => (
              <tr key={clip.sourceUrl}>
                <th scope="row">
                  <ExtLink href={clip.sourceUrl} icon>
                    {clip.title}
                  </ExtLink>
                </th>
                <td data-label="Made by">{clip.author}</td>
                <td data-label="License">{clip.license}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
