import { initials } from "@/lib/model";
import { ExtLink } from "@/components/tv/ExtLink";

export type PortraitPhoto = {
  src?: string | null;
  small?: string | null;
  credit?: string;
  license?: string;
  sourceUrl?: string;
} | null;

export function PersonPortrait({ name, photo, width = 64, height = 80, eager, credit = false, alt = "" }: { name: string; photo?: PortraitPhoto; width?: number; height?: number; eager?: boolean; credit?: boolean; alt?: string }) {
  const src = photo?.small ?? photo?.src ?? null;
  const showCredit = Boolean(credit && photo?.credit && photo.sourceUrl && photo.license && (photo.license.startsWith("CC") || photo.license === "CC0"));
  return (
    <figure className="ppic">
      <span className={`oph${src ? "" : " noimg"}`} style={{ width, height }}>
        {src ? <img src={src} alt={alt} width={width} height={height} loading={eager ? "eager" : "lazy"} /> : <span className="ini" aria-hidden="true">{initials(name)}</span>}
      </span>
      {showCredit ? <figcaption className="ppic-credit"><ExtLink href={photo!.sourceUrl!}>{photo!.credit}</ExtLink></figcaption> : null}
    </figure>
  );
}
