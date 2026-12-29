export type Sleep = (ms: number) => Promise<void>;

export const realSleep: Sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Runs tasks one at a time, starting each at least `intervalMs` after the previous one
 * started. MusicBrainz allows 1 request per second per client.
 */
export function createRateLimiter(
  intervalMs: number,
  clock: { now: () => number; sleep: Sleep } = { now: Date.now, sleep: realSleep },
) {
  let queue: Promise<unknown> = Promise.resolve();
  let lastStart = Number.NEGATIVE_INFINITY;

  return function schedule<T>(task: () => Promise<T>): Promise<T> {
    const result = queue.then(async () => {
      const wait = lastStart + intervalMs - clock.now();
      if (wait > 0) await clock.sleep(wait);
      lastStart = clock.now();
      return task();
    });
    // A failed task must not block the ones after it.
    queue = result.catch(() => undefined);
    return result;
  };
}
