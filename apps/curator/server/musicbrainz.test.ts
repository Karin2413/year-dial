import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { all, openDb } from './db';
import {
  createMusicBrainzClient,
  extractLinks,
  type MbRecording,
  suggestYear,
  summarize,
} from './musicbrainz';

const fixture = (name: string): string =>
  readFileSync(join(import.meta.dirname, '__fixtures__', `${name}.json`), 'utf8');
const recording = (name: string) => JSON.parse(fixture(name)) as MbRecording;

const NEON = '0b6a3f0e-1c1d-4d7e-9a51-2f3c4b5a6d70';

/** A fake fetch that answers from a list of responses and records the requests. */
function fakeFetch(responses: Array<{ status: number; body?: string }>) {
  const calls: Array<{ url: string; headers: Record<string, string> }> = [];
  const fn = vi.fn((url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), headers: (init?.headers ?? {}) as Record<string, string> });
    const next = responses.shift();
    if (!next) throw new Error('Unexpected extra request');
    return Promise.resolve(new Response(next.body ?? '', { status: next.status }));
  });
  return { fn: fn as unknown as typeof fetch, calls };
}

/** A clock that moves forward only when something sleeps, so tests run instantly. */
function fakeClock(start = Date.parse('2026-12-29T10:00:00Z')) {
  let time = start;
  const sleeps: number[] = [];
  return {
    now: () => time,
    sleep: (ms: number) => {
      sleeps.push(ms);
      time += ms;
      return Promise.resolve();
    },
    advance: (ms: number) => {
      time += ms;
    },
    sleeps,
  };
}

function client(responses: Array<{ status: number; body?: string }>) {
  const db = openDb(':memory:');
  const fetch = fakeFetch(responses);
  const clock = fakeClock();
  const mb = createMusicBrainzClient({
    db,
    contactUrl: 'https://example.test/contact',
    fetch: fetch.fn,
    now: clock.now,
    sleep: clock.sleep,
  });
  return { mb, db, fetch, clock };
}

describe('suggestYear', () => {
  it('takes the earliest Official release and ignores bootlegs', () => {
    const suggestion = suggestYear(recording('recording-neon-skyline'));
    expect(suggestion.year).toBe(1985);
    expect(suggestion.source).toBe('official-release');
    expect(suggestion.evidence.map((e) => [e.releaseTitle, e.date, e.counted])).toEqual([
      ['Live in Rotterdam', '1983-11-02', false],
      ['Neon Skyline', '1985', true],
      ['Neon Skyline', '1985-03-11', true],
      ['Greatest Hits', '1991-05-20', false],
      ['Radio Sampler', null, false],
    ]);
  });

  it('falls back to first-release-date when there is no dated Official release', () => {
    expect(suggestYear(recording('recording-promo-only'))).toMatchObject({
      year: 1990,
      source: 'first-release-date',
    });
  });

  it('suggests nothing when there are no dates at all', () => {
    expect(suggestYear(recording('recording-no-dates'))).toEqual({
      year: null,
      source: null,
      evidence: [],
    });
  });
});

describe('extractLinks', () => {
  it('keeps the first allowed link per service and drops everything else', () => {
    expect(extractLinks(recording('recording-neon-skyline'))).toEqual({
      youtube: 'https://www.youtube.com/watch?v=Ab3dE5gH7jK',
      spotify: 'https://open.spotify.com/track/7GhIk7Il098yCjg4BQjzvb',
    });
  });

  it('returns no links when there are no relations', () => {
    expect(extractLinks(recording('recording-no-dates'))).toEqual({});
  });
});

describe('summarize', () => {
  it('joins the artist credits', () => {
    expect(summarize(recording('recording-neon-skyline'))).toEqual({
      mbid: NEON,
      title: 'Neon Skyline',
      artist: 'The Velvet Arcade feat. Mira Solano',
      firstReleaseDate: '1983-11-02',
      disambiguation: null,
    });
  });
});

describe('MusicBrainz client', () => {
  it('searches with the right URL and User-Agent', async () => {
    const { mb, fetch } = client([{ status: 200, body: fixture('search-neon-skyline') }]);
    const results = await mb.searchRecordings('  neon skyline ');
    expect(results.map((r) => [r.title, r.artist, r.disambiguation])).toEqual([
      ['Neon Skyline', 'The Velvet Arcade feat. Mira Solano', null],
      ['Neon Skyline', 'The Velvet Arcade', 'extended mix'],
    ]);
    expect(fetch.calls[0]?.url).toBe(
      'https://musicbrainz.org/ws/2/recording?query=neon%20skyline&limit=25&fmt=json',
    );
    expect(fetch.calls[0]?.headers['User-Agent']).toBe(
      'YearDialCurator/0.1.0 ( https://example.test/contact )',
    );
  });

  it('does not call MusicBrainz for an empty search', async () => {
    const { mb, fetch } = client([]);
    expect(await mb.searchRecordings('   ')).toEqual([]);
    expect(fetch.calls).toHaveLength(0);
  });

  it('looks up a recording with releases, URL relationships and artist credits', async () => {
    const { mb, fetch } = client([{ status: 200, body: fixture('recording-neon-skyline') }]);
    const result = await mb.getRecording(NEON);
    expect(result.title).toBe('Neon Skyline');
    expect(fetch.calls[0]?.url).toBe(
      `https://musicbrainz.org/ws/2/recording/${NEON}?inc=releases+url-rels+artist-credits&fmt=json`,
    );
  });

  it('refuses ids that are not MusicBrainz ids', async () => {
    const { mb, fetch } = client([]);
    await expect(mb.getRecording('../../etc')).rejects.toThrow('Not a MusicBrainz id.');
    expect(fetch.calls).toHaveLength(0);
  });

  it('waits a second between requests', async () => {
    const { mb, clock } = client([
      { status: 200, body: fixture('search-neon-skyline') },
      { status: 200, body: fixture('recording-neon-skyline') },
    ]);
    await Promise.all([mb.searchRecordings('neon'), mb.getRecording(NEON)]);
    expect(clock.sleeps).toEqual([1000]);
  });

  it('retries on 503 with growing waits, then succeeds', async () => {
    const { mb, fetch, clock } = client([
      { status: 503 },
      { status: 503 },
      { status: 200, body: fixture('recording-neon-skyline') },
    ]);
    await mb.getRecording(NEON);
    expect(fetch.calls).toHaveLength(3);
    // Backoff waits of 1 s and 2 s. The limiter does not add more, because a second passed.
    expect(clock.sleeps).toEqual([1000, 2000]);
  });

  it('gives up after 3 retries', async () => {
    const { mb, fetch } = client([
      { status: 503 },
      { status: 503 },
      { status: 503 },
      { status: 503 },
    ]);
    await expect(mb.getRecording(NEON)).rejects.toThrow('MusicBrainz is busy');
    expect(fetch.calls).toHaveLength(4);
  });

  it('does not retry other errors', async () => {
    const { mb, fetch } = client([{ status: 404 }]);
    await expect(mb.getRecording(NEON)).rejects.toMatchObject({ status: 404 });
    expect(fetch.calls).toHaveLength(1);
  });

  it('rejects answers in an unexpected shape', async () => {
    const { mb } = client([{ status: 200, body: '{"recordings": "nope"}' }]);
    await expect(mb.searchRecordings('neon')).rejects.toThrow('Unexpected answer');
  });

  it('answers repeated requests from the cache for 7 days', async () => {
    const { mb, db, fetch, clock } = client([
      { status: 200, body: fixture('recording-neon-skyline') },
      { status: 200, body: fixture('recording-neon-skyline') },
    ]);
    await mb.getRecording(NEON);
    clock.advance(6 * 24 * 60 * 60 * 1000);
    await mb.getRecording(NEON);
    expect(fetch.calls).toHaveLength(1);
    expect(all(db, 'SELECT url FROM mb_cache')).toHaveLength(1);

    clock.advance(2 * 24 * 60 * 60 * 1000);
    await mb.getRecording(NEON);
    expect(fetch.calls).toHaveLength(2);
    expect(all(db, 'SELECT url FROM mb_cache')).toHaveLength(1);
  });
});
