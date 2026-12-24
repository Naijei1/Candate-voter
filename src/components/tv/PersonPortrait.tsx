import { TextLink } from "@/components/ui";
import { initials } from "@/lib/model";

export type PortraitPhoto = {
  src?: string | null;
  small?: string | null;
  credit?: string;
  license?: string;
  licenseUrl?: string | null;
  sourceUrl?: string;
  changes?: string | null;
} | null;

function portraitSrc(photo: PortraitPhoto | undefined, preferFull?: boolean): string | null {
  if (!photo) return null;
  return preferFull ? photo.src ?? photo.small ?? null : photo.small ?? photo.src ?? null;
}

function needsCredit(photo: PortraitPhoto | undefined, credit?: boolean): boolean {
  return Boolean(credit && photo?.credit && photo.sourceUrl && photo.license && (photo.license.startsWith("CC") || photo.license === "CC0"));
}

function creditNote(photo: NonNullable<PortraitPhoto>): string {
  return photo.changes ? `${photo.credit}. ${photo.changes}` : photo.credit ?? "";
}

export function PortraitCredit({ photo }: { photo?: PortraitPhoto }) {
  if (!needsCredit(photo, true) || !photo?.credit) return null;
  return <p className="ppic-credit"><TextLink href="/sources#credits">{creditNote(photo)}</TextLink></p>;
}

export function PersonPortrait({ name, photo, width = 64, height = 80, eager, credit = false, preferFull = false, alt = "" }: { name: string; photo?: PortraitPhoto; width?: number; height?: number; eager?: boolean; credit?: boolean; preferFull?: boolean; alt?: string }) {
  const src = portraitSrc(photo, preferFull);
  const showCredit = needsCredit(photo, credit);
  const face = (
    <span className={`oph${src ? "" : " noimg"}`} style={{ width, height }}>
      {src ? <img src={src} alt={alt} width={width} height={height} loading={eager ? "eager" : "lazy"} /> : <span className="ini" aria-hidden="true" style={{ fontSize: Math.max(14, Math.round(width * 0.28)) }}>{initials(name)}</span>}
    </span>
  );
  if (!showCredit) return <span className="ppic">{face}</span>;
  return (
    <figure className="ppic">
      {face}
      <figcaption className="ppic-credit"><TextLink href="/sources#credits">{creditNote(photo!)}</TextLink></figcaption>
    </figure>
  );
}
