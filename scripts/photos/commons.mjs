import { retryWiki } from "./http.mjs";
import { classifyLicense, creditLine, stripHtml } from "./license.mjs";

export function fileTitle(value) {
  let raw = String(value ?? "").trim();
  try {
    raw = decodeURIComponent(raw);
  } catch {
    raw = String(value ?? "").trim();
  }
  const text = raw.replace(/^.*(?:Special:FilePath\/|\/wiki\/File:|File:)/i, "");
  return text ? `File:${text.replace(/_/g, " ")}` : null;
}

function pageRecord(page, title) {
  const info = page?.imageinfo?.[0];
  if (!info) return null;
  const meta = info.extmetadata ?? {};
  const author = stripHtml(meta.Artist?.value || meta.Credit?.value || "");
  const license = classifyLicense(meta.LicenseShortName?.value, {
    license: meta.License?.value,
    usageTerms: meta.UsageTerms?.value,
    licenseUrl: stripHtml(meta.LicenseUrl?.value) || null,
  });
  return {
    title: page.title ?? title,
    pageUrl: `https://commons.wikimedia.org/wiki/${encodeURIComponent((page.title ?? title).replace(/ /g, "_"))}`,
    thumbUrl: info.thumburl || info.url,
    originalUrl: info.url,
    width: info.thumbwidth || info.width,
    height: info.thumbheight || info.height,
    author,
    license,
    description: stripHtml(meta.ImageDescription?.value || ""),
  };
}

export async function commonsFile(http, image) {
  const title = fileTitle(image);
  if (!title) return null;
  const url = `https://commons.wikimedia.org/w/api.php?action=query&titles=${encodeURIComponent(title)}&prop=imageinfo&iiprop=url|size|mime|extmetadata&iiurlwidth=960&format=json&maxlag=5`;
  const data = await retryWiki(() => http.json(url));
  const page = Object.values(data.query?.pages ?? {})[0];
  return pageRecord(page, title);
}

export async function commonsFiles(http, images) {
  const titles = [...new Set(images.map(fileTitle).filter(Boolean))];
  const out = new Map();
  for (let i = 0; i < titles.length; i += 50) {
    const batch = titles.slice(i, i + 50);
    const url = `https://commons.wikimedia.org/w/api.php?action=query&titles=${batch.map(encodeURIComponent).join("|")}&prop=imageinfo&iiprop=url|size|mime|extmetadata&iiurlwidth=960&format=json&maxlag=5`;
    const data = await retryWiki(() => http.json(url));
    const pages = Object.values(data.query?.pages ?? {});
    const normalized = new Map((data.query?.normalized ?? []).map((row) => [row.from, row.to]));
    for (const title of batch) {
      const want = normalized.get(title) ?? title;
      const page = pages.find((row) => row.title === want || row.title === title);
      const record = pageRecord(page, title);
      if (record) out.set(title, record);
    }
  }
  return out;
}

export function commonsRecord(person, file, rendered, today, identity) {
  return {
    name: person.name,
    state: person.state,
    src: rendered.src,
    small: rendered.small,
    credit: creditLine(file.author, file.license.license),
    author: file.author,
    license: file.license.license,
    licenseUrl: file.license.licenseUrl,
    sourceUrl: file.pageUrl,
    imageSourceUrl: file.thumbUrl,
    sourceHash: rendered.hash,
    sourceDate: today,
    changes: "Cropped and resized",
    identity,
  };
}
