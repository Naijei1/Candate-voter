export function clean(value: string): string {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

export function plainText(html: string): string {
  return html.replace(/<[^>]*>/g, " ").replace(/&(?:quot|amp|apos|#39|#34|nbsp);/g, (entity) => ({
    "&quot;": '"', "&amp;": "&", "&apos;": "'", "&#39;": "'", "&#34;": '"', "&nbsp;": " ",
  })[entity] ?? entity).replace(/\s+/g, " ").trim();
}

export function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function slug(text: string): string {
  return text
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function lettersKey(name: string): string {
  return nameKey(name).replace(/[0-9]/g, "");
}

export function nameKey(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "");
}

export function httpsUrl(value: string | null | undefined): string | null {
  const text = value?.trim() ?? "";
  if (!text) return null;
  try {
    const url = new URL(text);
    if (url.protocol !== "https:") return null;
    return url.toString();
  } catch {
    return null;
  }
}

export function upgradeHttpUrl(value: unknown): string | null {
  const raw = text(value);
  return raw && /^https?:\/\//i.test(raw) ? raw.replace(/^http:\/\//i, "https://") : null;
}

export function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

const SMALL = new Set(["and", "for", "of", "the", "to", "in", "on", "a", "an"]);
const KEEP = /^(PAC|PACs|LLC|USA|US|II|III|IV|KY|DC|DBA)$/i;

export function committeeTitle(name: string): string {
  return name.toLowerCase().split(/\s+/)
    .map((word, index) => {
      if (KEEP.test(word.replace(/[.,]/g, ""))) return word.toUpperCase();
      if (index > 0 && SMALL.has(word)) return word;
      return word.replace(/^([("']?)([a-z])/, (_, lead: string, letter: string) => lead + letter.toUpperCase());
    })
    .join(" ")
    .replace(/,\s*Inc\.?$/i, ", Inc.");
}

export function displayName(name: string): string {
  return name === name.toUpperCase() ? committeeTitle(name) : name;
}


const ROMAN = /^(?:i{1,3}|iv|v|vi{0,3}|ix|x{1,3})$/i;
const KEEP_UPPER = new Set(["USA", "US", "ISD", "CUSD", "FPD", "PUD", "LLC", "BOCES", "ESD", "MUD", "WCID", "NW", "NE", "SW", "SE"]);

export function governmentDisplayName(raw: string): string {
  if (raw !== raw.toUpperCase()) return raw;
  return raw.split(/(\s+)/)
    .map((part) => {
      if (!part.trim() || /\d/.test(part)) return part;
      const bare = part.replace(/[^A-Za-z]/g, "");
      if (KEEP_UPPER.has(bare) || (ROMAN.test(bare) && bare.length > 1)) return part;
      return part.toLowerCase()
        .replace(/(^|[-'’/(])([a-z])/g, (_, lead: string, letter: string) => lead + letter.toUpperCase())
        .replace(/^Mc([a-z])/, (_, letter: string) => `Mc${letter.toUpperCase()}`);
    })
    .join("")
    .replace(/\b(Of|The|And|For|In|On|At)\b(?!$)/g, (word, _w, offset: number) => (offset === 0 ? word : word.toLowerCase()));
}
