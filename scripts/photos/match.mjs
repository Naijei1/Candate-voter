const SUFFIX = new Set(["jr", "sr", "ii", "iii", "iv", "v", "2nd", "3rd"]);
const NICK = {
  abe: ["abraham"],
  andy: ["andrew"],
  ben: ["benjamin"],
  bill: ["william"],
  billy: ["william"],
  bob: ["robert"],
  bobby: ["robert"],
  chris: ["christopher", "christian", "christine", "christina"],
  dan: ["daniel"],
  danny: ["daniel"],
  dave: ["david"],
  dick: ["richard"],
  ed: ["edward", "edwin"],
  eddie: ["edward"],
  fred: ["frederick", "fredrick"],
  hal: ["harold"],
  jack: ["john"],
  jake: ["jacob"],
  jim: ["james"],
  jimmy: ["james"],
  joe: ["joseph"],
  johnny: ["john"],
  jon: ["jonathan", "john"],
  kate: ["katherine", "catherine"],
  kathy: ["katherine", "catherine"],
  liz: ["elizabeth"],
  matt: ["matthew"],
  meg: ["margaret"],
  mike: ["michael"],
  nancy: ["ann", "anne"],
  peggy: ["margaret"],
  nick: ["nicholas"],
  pat: ["patrick", "patricia"],
  rick: ["richard"],
  rob: ["robert"],
  sam: ["samuel", "samantha"],
  steve: ["steven", "stephen"],
  sue: ["susan", "suzanne"],
  ted: ["edward", "theodore"],
  tim: ["timothy"],
  tom: ["thomas"],
  tony: ["anthony"],
  will: ["william"],
  billie: ["william"],
  becky: ["rebecca"],
  jen: ["jennifer"],
  jenny: ["jennifer"],
  alex: ["alexander", "alexandra"],
  sandy: ["sandra"],
  vicky: ["victoria"],
  kim: ["kimberly"],
};

export function fold(value) {
  return String(value ?? "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function tokens(value) {
  return fold(value).split(" ").filter(Boolean);
}

function isInitial(token) {
  return token.length === 1;
}

function suffixOf(parts) {
  const last = parts.at(-1);
  return last && SUFFIX.has(last) ? last : null;
}

function stripSuffix(parts) {
  return suffixOf(parts) ? parts.slice(0, -1) : parts;
}

export function parseFecName(value) {
  const raw = String(value ?? "").trim();
  const comma = raw.indexOf(",");
  if (comma < 0) return parsePersonName(raw);
  const lastParts = stripSuffix(tokens(raw.slice(0, comma)));
  const given = tokens(raw.slice(comma + 1));
  const suffix = suffixOf(tokens(raw.slice(0, comma))) ?? suffixOf(given);
  const givenClean = stripSuffix(given);
  return {
    first: givenClean[0] ?? "",
    middle: givenClean.slice(1).filter((part) => part),
    last: lastParts.join(" "),
    suffix,
    given: givenClean,
  };
}

export function parsePersonName(value) {
  const parts = tokens(value);
  const suffix = suffixOf(parts);
  const clean = stripSuffix(parts);
  if (clean.length === 0) return { first: "", middle: [], last: "", suffix, given: [] };
  if (clean.length === 1) return { first: clean[0], middle: [], last: clean[0], suffix, given: [clean[0]] };
  return {
    first: clean[0],
    middle: clean.slice(1, -1),
    last: clean.at(-1),
    suffix,
    given: clean.slice(0, -1),
  };
}

export function displayFecName(value) {
  const parsed = parseFecName(value);
  const given = parsed.given.map((part) => part.replace(/\b\w/g, (ch) => ch.toUpperCase())).join(" ");
  const last = parsed.last.replace(/\b\w/g, (ch) => ch.toUpperCase());
  const suffix = parsed.suffix ? ` ${parsed.suffix.toUpperCase()}` : "";
  return `${given} ${last}${suffix}`.trim();
}

function nickMatch(left, right) {
  if (!left || !right) return false;
  if (left === right) return true;
  const a = NICK[left] ?? [];
  const b = NICK[right] ?? [];
  return a.includes(right) || b.includes(left) || a.some((item) => b.includes(item));
}

function firstNamesAlign(candidate, entity) {
  if (!candidate.first || !entity.first) return { ok: false, nickname: false };
  if (candidate.first === entity.first) return { ok: true, nickname: false };
  if (candidate.given.includes(entity.first) || entity.given.includes(candidate.first)) return { ok: true, nickname: true };
  if (nickMatch(candidate.first, entity.first)) return { ok: true, nickname: true };
  if (candidate.given.some((part) => nickMatch(part, entity.first))) return { ok: true, nickname: true };
  return { ok: false, nickname: false };
}

function initials(parts) {
  return parts.flatMap((part) => (isInitial(part) ? [part] : part ? [part[0]] : []));
}

export function middleConflict(candidate, entity) {
  const left = initials(candidate.middle);
  const right = initials(entity.middle);
  if (!left.length || !right.length) return false;
  return left[0] !== right[0];
}

export function suffixConflict(candidate, entity) {
  if (!candidate.suffix || !entity.suffix) return false;
  return candidate.suffix !== entity.suffix;
}

export function namesAlign(candidateName, entityName) {
  const candidate = typeof candidateName === "string" ? parseFecName(candidateName.includes(",") ? candidateName : candidateName) : candidateName;
  const entity = typeof entityName === "string" ? parsePersonName(entityName) : entityName;
  if (!candidate.last || !entity.last) return { ok: false, nickname: false };
  if (candidate.last !== entity.last && !candidate.last.endsWith(` ${entity.last}`) && !entity.last.endsWith(` ${candidate.last}`)) return { ok: false, nickname: false };
  const first = firstNamesAlign(candidate, entity);
  if (!first.ok) return { ok: false, nickname: false };
  if (middleConflict(candidate, entity) || suffixConflict(candidate, entity)) return { ok: false, nickname: first.nickname, conflict: true };
  return { ok: true, nickname: first.nickname };
}

function yearOf(value) {
  const match = /([+-]?\d{4})/.exec(String(value ?? ""));
  return match ? Math.abs(Number(match[1])) : null;
}

export function ageIn(entity, year = 2026) {
  const born = yearOf(entity.birth);
  return born ? year - born : null;
}

export function implausibleAge(candidate, entity, year = 2026) {
  const age = ageIn(entity, year);
  if (age == null) return false;
  const min = candidate.office === "S" ? 30 : 25;
  return age < min || age > 105;
}

export function politicalRole(entity) {
  return Boolean(entity.politician || (entity.positions ?? []).length || (entity.candidacies ?? []).length);
}

function stateMentioned(text, state) {
  if (!state || !text) return false;
  let hay = ` ${text} `;
  if (state === "virginia") hay = hay.replace(/ west virginia /g, " ");
  if (state === "kansas") hay = hay.replace(/ arkansas /g, " ");
  return hay.includes(` ${state} `);
}

export function stateTied(entity, stateName, stateQid) {
  const state = fold(stateName);
  const desc = fold(entity.description);
  const politician = /politician|senator|representative|governor|congress/.test(desc);
  if (state && stateMentioned(desc, state) && (politician || politicalRole(entity))) return true;
  if (stateQid && (entity.jurisdictions ?? []).includes(stateQid)) return true;
  const labels = [...(entity.positionLabels ?? []), ...(entity.candidacyLabels ?? [])].map(fold);
  return Boolean(state && labels.some((label) => stateMentioned(label, state)));
}

export function labelSupports(candidate, entity) {
  const label = namesAlign(candidate, parsePersonName(entity.label));
  if (label.ok) return label;
  const full = entity.fullName ? namesAlign(candidate, parsePersonName(entity.fullName)) : { ok: false };
  if (full.ok) return { ok: true, nickname: true };
  return label;
}

export function evaluateNameMatch(candidate, entity, hit = {}) {
  const reasons = [];
  if (!entity?.human) return { accept: false, queue: false, reason: "not a human", signals: reasons };
  if (entity.dead) return { accept: false, queue: false, reason: "death date", signals: reasons };
  const candidateName = parseFecName(candidate.fecName ?? candidate.name);
  const aligned = labelSupports(candidateName, entity);
  const aliasOnly = hit.matchType === "alias" && !aligned.ok;
  if (!aligned.ok && !aliasOnly) {
    const aliasHit = (entity.aliases ?? []).some((alias) => namesAlign(candidateName, parsePersonName(alias)).ok);
    if (!aliasHit) return { accept: false, queue: false, reason: "name mismatch", signals: reasons };
    return { accept: false, queue: true, reason: "alias-only match", signals: ["alias"] };
  }
  if (aliasOnly || hit.matchType === "alias") {
    return { accept: false, queue: true, reason: "alias-only match", signals: ["alias"] };
  }
  if (aligned.conflict || middleConflict(candidateName, parsePersonName(entity.label)) || suffixConflict(candidateName, parsePersonName(entity.label))) {
    return { accept: false, queue: false, reason: "middle initial or suffix conflict", signals: ["conflict"] };
  }
  reasons.push("label");
  if (aligned.nickname) reasons.push("nickname");
  if (!politicalRole(entity)) return { accept: false, queue: true, reason: "no political role", signals: reasons };
  reasons.push("role");
  if (!stateTied(entity, candidate.stateName, candidate.stateQid)) return { accept: false, queue: true, reason: "state not tied to role", signals: reasons };
  reasons.push("state");
  if (implausibleAge(candidate, entity)) return { accept: false, queue: true, reason: "implausible age", signals: reasons };
  return { accept: true, queue: false, reason: "strict name match", signals: reasons };
}

export function chooseNameMatch(candidate, entities, hits = []) {
  const evaluated = entities.map((entity) => {
    const hit = hits.find((row) => row.id === entity.id) ?? {};
    return { entity, hit, result: evaluateNameMatch(candidate, entity, hit) };
  });
  const accepted = evaluated.filter((row) => row.result.accept);
  const queued = evaluated.filter((row) => row.result.queue);
  if (accepted.length === 1 && queued.length === 0) return { status: "accept", match: accepted[0], queued, evaluated };
  if (accepted.length > 1) return { status: "queue", match: null, queued: [...accepted, ...queued], evaluated, reason: "ambiguous results" };
  if (accepted.length === 1 && queued.length) return { status: "queue", match: accepted[0], queued: [...accepted, ...queued], evaluated, reason: "ambiguous results" };
  if (queued.length) return { status: "queue", match: queued[0], queued, evaluated, reason: queued[0].result.reason };
  return { status: "none", match: null, queued, evaluated };
}

function lastNamesMatch(left, right) {
  if (!left || !right) return false;
  if (left === right) return true;
  return left.endsWith(` ${right}`) || right.endsWith(` ${left}`);
}

export function fecNamesMatch(left, right) {
  const a = parseFecName(left);
  const b = typeof right === "string" && right.includes(",") ? parseFecName(right) : parsePersonName(right);
  if (!lastNamesMatch(a.last, b.last)) return false;
  if (middleConflict(a, b) || suffixConflict(a, b)) return false;
  return firstNamesAlign(a, b).ok;
}

export function samePhotoName(left, right) {
  if (!fold(left) || !fold(right)) return false;
  return fecNamesMatch(left, right) || fecNamesMatch(right, left);
}
