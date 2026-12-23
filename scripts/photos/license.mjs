const LICENSE_URL = {
  "CC0": "https://creativecommons.org/publicdomain/zero/1.0/",
  "CC BY 2.0": "https://creativecommons.org/licenses/by/2.0/",
  "CC BY 2.5": "https://creativecommons.org/licenses/by/2.5/",
  "CC BY 3.0": "https://creativecommons.org/licenses/by/3.0/",
  "CC BY 4.0": "https://creativecommons.org/licenses/by/4.0/",
  "CC BY-SA 2.0": "https://creativecommons.org/licenses/by-sa/2.0/",
  "CC BY-SA 2.5": "https://creativecommons.org/licenses/by-sa/2.5/",
  "CC BY-SA 3.0": "https://creativecommons.org/licenses/by-sa/3.0/",
  "CC BY-SA 4.0": "https://creativecommons.org/licenses/by-sa/4.0/",
};

export function stripHtml(value) {
  return String(value ?? "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, "\"")
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeLicense(value) {
  const text = stripHtml(value).replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
  if (!text) return "";
  if (/^cc0\b/i.test(text) || /public domain dedication/i.test(text)) return "CC0";
  if (/^public domain\b/i.test(text) || /^pd\b/i.test(text) || /pd-usgov/i.test(text) || /pd-us/i.test(text)) return "Public domain";
  const cc = /cc\s*by(?:\s*-?\s*sa)?\s*(\d(?:\.\d)?)/i.exec(text);
  if (!cc) return text;
  const sa = /by\s*-?\s*sa/i.test(text);
  return `CC BY${sa ? "-SA" : ""} ${cc[1]}`;
}

export function classifyLicense(shortName, extras = {}) {
  const license = normalizeLicense(shortName || extras.license || extras.usageTerms);
  const blob = `${shortName ?? ""} ${extras.license ?? ""} ${extras.usageTerms ?? ""} ${extras.copyrighted ?? ""}`;
  if (/deletion|missing permission|fair use/i.test(blob)) return { ok: false, reason: "rejected-flag" };
  if (/cc[\s-]*by[\s-]*nc|cc[\s-]*by[\s-]*nd|\bnc\b|noncommercial|\bnd\b|noderiv|gfdl/i.test(`${blob} ${license}`)) return { ok: false, reason: "restricted" };
  if (/copyrighted free use/i.test(blob)) return { ok: false, queue: true, reason: "copyrighted-free-use" };
  if (/public domain mark|pdm-owner/i.test(blob)) return { ok: false, queue: true, reason: "pdm-owner" };
  if (license === "Public domain" || license === "CC0") return { ok: true, license, licenseUrl: license === "CC0" ? LICENSE_URL.CC0 : extras.licenseUrl ?? null };
  if (LICENSE_URL[license]) return { ok: true, license, licenseUrl: extras.licenseUrl || LICENSE_URL[license] };
  return { ok: false, reason: "unknown-license" };
}

export function creditLine(author, license) {
  if (license === "Public domain") return `${author} · Public domain`;
  return `${author}, ${license}, via Wikimedia Commons`;
}
