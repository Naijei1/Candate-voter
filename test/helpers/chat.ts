import type { ChatDeps } from "../../src/lib/chat/pipeline";
import { createRateLimiter } from "../../src/lib/chat/rate-limit";
import type { ConverseFn, ConverseResponse } from "../../src/lib/chat/types";
import type { MemoryVoterRepository } from "../../src/lib/data/memory-repository";

export function scripted(steps: ConverseResponse[]) {
  const seen: Array<{ system: string; messages: string }> = [];
  const converse: ConverseFn = async input => {
    const step = steps[seen.length];
    seen.push({ system: input.system, messages: JSON.stringify(input.messages) });
    if (!step) throw new Error("unexpected converse call");
    return step;
  };
  return Object.defineProperty(Object.assign(converse, { seen }), "calls", { get: () => seen.length }) as
    ConverseFn & { seen: typeof seen; readonly calls: number };
}

export function chatFixture(now: Date, siteRoot: string, env: ChatDeps["env"]) {
  return (repo: MemoryVoterRepository, converse: ConverseFn, extra: Partial<ChatDeps> = {}): ChatDeps => ({
    env: { ...env }, now, repository: () => repo, converse, siteRoot,
    dailyLimiter: { take: () => ({ ok: true }) },
    rateLimiter: createRateLimiter({ limit: 20, windowMs: 60_000 }),
    ...extra,
  });
}
