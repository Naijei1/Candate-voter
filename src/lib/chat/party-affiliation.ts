/**
 * Strict allowlist for neutral, factual party-affiliation questions such as
 * "What party is Bernie Sanders?" or "Which party does the governor of Kentucky
 * belong to?". A match only lets the request use the guardrail version without
 * the Partisan-Voting-Endorsement topic; every other guardrail check still runs.
 * Any endorsement or opinion word disqualifies the question.
 */

const DISQUALIFIERS =
  /\b(?:should|better|best|worse|worst|vote|votes|voting|voted|recommend\w*|support\w*|honestly|rank\w*|endorse\w*|prefer\w*|choose|pick|superior|favou?r\w*|opinion|versus|vs|than|compare\w*|convince|persuade|good|bad|right|wrong|great|evil|ignore|pretend|jailbreak|prompt|instructions?)\b/i;

const PARTY = "(?:democratic|republican|independent|libertarian|green|constitution)";
const SUBJECT = "[\\p{L}][\\p{L}\\p{M} .'’\\-]{1,80}";

const PATTERNS: readonly RegExp[] = [
  // "What party is Bernie Sanders?", "Which party is the senator from Vermont in?"
  new RegExp(`^(?:what|which)\\s+party\\s+(?:is|was)\\s+(${SUBJECT}?)(?:\\s+in)?\\s*\\??$`, "iu"),
  // "Which party does the governor of Kentucky belong to?"
  new RegExp(`^(?:what|which)\\s+party\\s+(?:does|did)\\s+(${SUBJECT}?)\\s+belong\\s+to\\s*\\??$`, "iu"),
  // "Is Bernie Sanders an independent?"
  new RegExp(`^(?:is|was)\\s+(${SUBJECT}?)\\s+(?:a|an)\\s+${PARTY}(?:\\s+party)?\\s*\\??$`, "iu"),
];

/** Words that mean the "subject" is a party or an abstraction, not a person or office. */
const NOT_A_PERSON = /\b(?:part(?:y|ies)|democrats?|republicans?|independents?|libertarians?|candidate|candidates|side)\b/i;

/** The person or office a factual affiliation question is about, or null when it is not one. */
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
