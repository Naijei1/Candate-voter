import { buildMetadata } from "@/lib/seo";
import Link from "next/link";
import film from "../../../data/ky-hero-film.json";
import { NextNote } from "@/components/ui/Guide";
import { ExtLink } from "@/components/tv/ExtLink";

export const metadata = buildMetadata("Podcast & Videos", "/videos");

export default function VideosPage() {
  return (
    <div className="wrap [@media(max-width:760px)]:[padding-inline:16px] [margin:0_auto] [max-width:calc(var(--content)_+_2_*_var(--gutter))] [padding-inline:var(--gutter)] [&.page-top]:[padding-top:var(--page-top)] [&.page-top_>_h1:first-child]:mt-0 [&.page-top_>_.crumbs_+_h1]:mt-0 page-root [@media(min-width:761px)]:pt-[32px] [@media(max-width:600px)]:[&_.sec-head]:flex-wrap [@media(max-width:600px)]:[&_.sec-head]:items-start [@media(max-width:760px)]:[&:has(.nf)_>_.lede]:mt-[8px]">
      <h1 className="t-h1 [&.pt]:mt-[8px] [@media(max-width:760px)]:text-[36px] [@media(max-width:760px)]:[body:has(.chead)_&.pt]:text-[28px] [@media(max-width:760px)]:[body:has(.chead)_&.pt]:pt-[12px] [text-wrap:balance] text-(--text) [font:700_var(--fs-5)/1.15_var(--serif)] tracking-[-.02em] pt [p&]:text-[16px] [p&]:leading-[1.45] [&:has(~_.pmore[open])]:hidden font-semibold [&.rep]:text-(--text) [&.dem]:text-(--text) [&.ind]:text-(--text) [&.oth]:text-(--text) [&.wi]:text-(--text) [&.lib]:text-(--text) [&.kp]:text-(--text)">Podcast &amp; Videos</h1>
      <p className="lede text-[18px] text-(--text-muted) mt-[12px] max-w-[62ch] [@media(max-width:760px)]:text-[18px] [@media(max-width:760px)]:[body:has(.chead)_&]:text-[16px] [@media(max-width:760px)]:[body:has(.chead)_&]:[margin-block:4px_8px] [@media(min-width:761px)]:text-[18px] [&.sm]:text-[16px] [&.sm]:mt-0 [&.sm]:mb-[16px]">
        No episodes have been published yet. When they are, they will be listed here first. Until then, the <Link href="/news">News Feed</Link> has the latest statements and reporting.
      </p>
      <NextNote>THE VOTE podcast and video updates.</NextNote>
      <section className="sec [@media(max-width:760px)]:mt-[48px] [margin-top:var(--sec-gap)] [&_.sec-head_+_.sec]:mt-[32px] [&_.sec_+_.sec]:mt-[56px] [@media(max-width:760px)]:[&_.sec-head_+_.sec]:mt-[24px] [@media(max-width:760px)]:[&_.sec_+_.sec]:mt-[40px] [@media(max-width:760px)]:[body:has(.phead)_&]:mt-[24px]" aria-labelledby="h-film">
        <h2 id="h-film" className="sec-t [body:has(.crumbs,_.page-root)_&:not(.sm)]:[border-left:0] [body:has(.crumbs,_.page-root)_&:not(.sm)]:pl-0 [body:has(.crumbs,_.page-root)_&]:[border-left-color:var(--red-600)] [body:has(.crumbs,_.page-root)_&]:[border-left:0] [body:has(.crumbs,_.page-root)_&]:pl-0 [font:700_var(--fs-3)/1.2_var(--serif)] tracking-[-.01em]">Footage in our opening film</h2>
        <p className="sec-sub text-(--text-muted) [@media(min-width:761px)]:text-[16px] text-(--ink-2) mt-[6px] max-w-[64ch]">Public domain and Creative Commons clips, credited to their makers.</p>
        <table className="rtab w-full [border-collapse:collapse] text-[16px] [&_th]:text-left [&_th]:[vertical-align:top] [&_th]:[padding:12px_16px_12px_0] [&_th]:[border-bottom:1px_solid_var(--border)] [&_td]:text-left [&_td]:[vertical-align:top] [&_td]:[padding:12px_16px_12px_0] [&_td]:[border-bottom:1px_solid_var(--border)] [&_thead_th]:[font:700_14px/1.3_var(--sans)] [&_thead_th]:text-(--text-muted) [&_thead_th]:[border-bottom-color:var(--border-strong)] [&_tbody_th]:font-semibold [&_tbody_th]:text-(--text) [&_td]:text-(--text-muted) [@media(max-width:600px)]:[&_thead]:absolute [@media(max-width:600px)]:[&_thead]:w-[1px] [@media(max-width:600px)]:[&_thead]:h-[1px] [@media(max-width:600px)]:[&_thead]:overflow-hidden [@media(max-width:600px)]:[&_thead]:[clip:rect(0_0_0_0)] [@media(max-width:600px)]:block [@media(max-width:600px)]:[&_tbody]:block [@media(max-width:600px)]:[&_tr]:block [@media(max-width:600px)]:[&_tr]:[padding:12px_0] [@media(max-width:600px)]:[&_tr]:[border-bottom:1px_solid_var(--border)] [@media(max-width:600px)]:[&_th]:block [@media(max-width:600px)]:[&_th]:[padding:2px_0] [@media(max-width:600px)]:[&_th]:[border:0] [@media(max-width:600px)]:[&_td]:block [@media(max-width:600px)]:[&_td]:[padding:2px_0] [@media(max-width:600px)]:[&_td]:[border:0] [@media(max-width:600px)]:[&_td:empty]:hidden mt-[16px] vid-t [&_th_a]:font-semibold [&_th_a]:inline-block [&_th_a]:[padding-block:12px] [&_th_a]:[margin-block:-12px] [&_td_a]:inline-block [&_td_a]:[padding-block:12px] [&_td_a]:[margin-block:-12px]">
          <thead><tr><th scope="col">Clip</th><th scope="col">Made by</th><th scope="col">License</th></tr></thead>
          <tbody>
            {film.map((clip) => (
              <tr key={clip.sourceUrl}>
                <th scope="row"><ExtLink href={clip.sourceUrl} icon>{clip.title}</ExtLink></th>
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
