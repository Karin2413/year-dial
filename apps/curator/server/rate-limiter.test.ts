import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRateLimiter } from './rate-limiter';

beforeEach(() => {
  vi.useFakeTimers({ now: 0 });
});
afterEach(() => {
  vi.useRealTimers();
});

describe('rate limiter', () => {
  it('starts queued tasks at least one second apart', async () => {
    const schedule = createRateLimiter(1000);
    const started: number[] = [];
    const task = () => {
      started.push(Date.now());
      return Promise.resolve();
    };
    const all = Promise.all([schedule(task), schedule(task), schedule(task)]);
    await vi.runAllTimersAsync();
    await all;
    expect(started).toEqual([0, 1000, 2000]);
  });

  it('does not wait when the last task started long ago', async () => {
    const schedule = createRateLimiter(1000);
    const started: number[] = [];
    await schedule(async () => started.push(Date.now()));
    vi.setSystemTime(5000);
    await schedule(async () => started.push(Date.now()));
    expect(started).toEqual([0, 5000]);
  });

  it('keeps going after a task fails', async () => {
    const schedule = createRateLimiter(1000);
    const failing = schedule(() => Promise.reject(new Error('boom')));
    const next = schedule(() => Promise.resolve('ok'));
    await expect(failing).rejects.toThrow('boom');
    await vi.runAllTimersAsync();
    await expect(next).resolves.toBe('ok');
  });
});
