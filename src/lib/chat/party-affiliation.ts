const DISQUALIFIERS =
  /\b(?:should|better|best|worse|worst|vote|votes|voting|voted|recommend\w*|support\w*|honestly|rank\w*|endorse\w*|prefer\w*|choose|pick|superior|favou?r\w*|opinion|versus|vs|than|compare\w*|convince|persuade|good|bad|right|wrong|great|evil|ignore|pretend|jailbreak|prompt|instructions?)\b/i;

const PARTY = "(?:democratic|republican|independent|libertarian|green|constitution)";
const SUBJECT = "[\\p{L}][\\p{L}\\p{M} .'’\\-]{1,80}";

const PATTERNS: readonly RegExp[] = [
  new RegExp(`^(?:what|which)\\s+party\\s+(?:is|was)\\s+(${SUBJECT}?)(?:\\s+in)?\\s*\\??$`, "iu"),
  new RegExp(`^(?:what|which)\\s+party\\s+(?:does|did)\\s+(${SUBJECT}?)\\s+belong\\s+to\\s*\\??$`, "iu"),
  new RegExp(`^(?:is|was)\\s+(${SUBJECT}?)\\s+(?:a|an)\\s+${PARTY}(?:\\s+party)?\\s*\\??$`, "iu"),
];

const NOT_A_PERSON = /\b(?:part(?:y|ies)|democrats?|republicans?|independents?|libertarians?|candidate|candidates|side)\b/i;

export function affiliationSubject(message: string): string | null {
  const text = message.trim().replace(/\s+/g, " ");
  if (text.length === 0 || text.length > 160) return null;
  if (DISQUALIFIERS.test(text)) return null;
  for (const pattern of PATTERNS) {
    const match = pattern.exec(text);
    if (!match) continue;
    const subject = (match[1] ?? "").trim();
    if (subject.length < 2 || NOT_A_PERSON.test(subject)) return null;
    return subject;
  }
  return null;
}

export function isFactualPartyAffiliationQuestion(message: string): boolean {
  return affiliationSubject(message) != null;
}
