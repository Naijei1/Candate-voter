export function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

export function remainingMs(context: { getRemainingTimeInMillis?: () => number } | undefined, fallback: number): number {
  const reported = context?.getRemainingTimeInMillis?.();
  if (typeof reported === "number") return reported;
  return fallback;
}

export async function retry<T>(
  run: () => Promise<T>,
  { tries, backoff, sleep = delay }: {
    tries: number;
    backoff: (attempt: number, error: unknown) => number | null;
    sleep?: (ms: number) => Promise<void>;
  },
): Promise<T> {
  if (!Number.isInteger(tries) || tries < 1) throw new RangeError("Invalid attempt count");
  for (let attempt = 1; ; attempt++) {
    try {
      return await run();
    } catch (error) {
      if (attempt >= tries) throw error;
      const wait = backoff(attempt, error);
      if (wait === null) throw error;
      await sleep(wait);
    }
  }
}

export function timeUntil(deadlineMs: number | undefined): number | null {
  if (deadlineMs == null) return null;
  return deadlineMs - Date.now();
}
