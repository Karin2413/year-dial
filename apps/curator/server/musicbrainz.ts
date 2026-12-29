/**
 * MusicBrainz client (ARCHITECTURE.md §4). Uses only CC0 core data: titles, artist credits,
 * release dates and URL relationships. At most 1 request per second, retries on 503.
 */
import { isAllowedLink, MUSIC_SERVICES, type MusicService } from '@year-dial/core';
import { z } from 'zod';
import { CURATOR_VERSION } from './config';
import { get, run, type Db } from './db';
import { createRateLimiter, realSleep, type Sleep } from './rate-limiter';

export const MB_BASE_URL = 'https://musicbrainz.org/ws/2';
const MAX_RETRIES = 3;
const FIRST_BACKOFF_MS = 1000;
const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

// ---- Response shapes (only the fields we use; MusicBrainz sends many more) ----

const artistCreditSchema = z.array(
  z.object({ name: z.string(), joinphrase: z.string().optional() }),
);

const releaseSchema = z.object({
  id: z.string(),
  title: z.string(),
  status: z.string().nullish(),
  date: z.string().nullish(),
  country: z.string().nullish(),
});

const recordingSchema = z.object({
  id: z.string(),
  title: z.string(),
  'artist-credit': artistCreditSchema.optional(),
  'first-release-date': z.string().nullish(),
  disambiguation: z.string().nullish(),
  releases: z.array(releaseSchema).optional(),
  relations: z
    .array(
      z.object({
        type: z.string(),
        'target-type': z.string().optional(),
        url: z.object({ resource: z.string() }).optional(),
      }),
    )
    .optional(),
});

const searchSchema = z.object({ recordings: z.array(recordingSchema) });

export type MbRecording = z.infer<typeof recordingSchema>;

export interface RecordingSummary {
  mbid: string;
  title: string;
  artist: string;
  firstReleaseDate: string | null;
  disambiguation: string | null;
}

export interface YearEvidence {
  releaseTitle: string;
  date: string | null;
  country: string | null;
  status: string | null;
  /** True when this release decided the suggested year. */
  counted: boolean;
}

export interface YearSuggestion {
  year: number | null;
  source: 'official-release' | 'first-release-date' | null;
  evidence: YearEvidence[];
}

export class MusicBrainzError extends Error {
  constructor(
    message: string,
    readonly status: number | null,
  ) {
    super(message);
  }
}

// ---- Pure helpers ----

export function artistName(recording: MbRecording): string {
  return (recording['artist-credit'] ?? [])
    .map((credit) => credit.name + (credit.joinphrase ?? ''))
    .join('')
    .trim();
}

export function summarize(recording: MbRecording): RecordingSummary {
  return {
    mbid: recording.id,
    title: recording.title,
    artist: artistName(recording),
    firstReleaseDate: recording['first-release-date'] || null,
    disambiguation: recording.disambiguation || null,
  };
}

function yearOf(date: string | null | undefined): number | null {
  const match = /^(\d{4})/.exec(date ?? '');
  return match ? Number(match[1]) : null;
}

/**
 * The earliest year among the recording's Official releases. `first-release-date` is only a
 * fallback, because MusicBrainz computes it from every release, including bootlegs and
 * promos. A human must still confirm the year ("Year verified").
 */
export function suggestYear(recording: MbRecording): YearSuggestion {
  const releases = [...(recording.releases ?? [])].sort((a, b) =>
    (a.date || '9999').localeCompare(b.date || '9999'),
  );
  const officialYears = releases
    .filter((release) => release.status === 'Official')
    .map((release) => yearOf(release.date))
    .filter((year): year is number => year !== null);
  const earliest = officialYears.length > 0 ? Math.min(...officialYears) : null;

  const evidence = releases.map((release) => ({
    releaseTitle: release.title,
    date: release.date || null,
    country: release.country || null,
    status: release.status || null,
    counted:
      earliest !== null && release.status === 'Official' && yearOf(release.date) === earliest,
  }));

  if (earliest !== null) return { year: earliest, source: 'official-release', evidence };
  const fallback = yearOf(recording['first-release-date']);
  return {
    year: fallback,
    source: fallback === null ? null : 'first-release-date',
    evidence,
  };
}

/** Streaming links from the recording's URL relationships. Only allow-listed URLs are kept. */
export function extractLinks(recording: MbRecording): Partial<Record<MusicService, string>> {
  const links: Partial<Record<MusicService, string>> = {};
  for (const relation of recording.relations ?? []) {
    const url = relation.url?.resource;
    if (!url) continue;
    const service = MUSIC_SERVICES.find((candidate) => isAllowedLink(candidate, url));
    if (service && !links[service]) links[service] = url;
  }
  return links;
}

// ---- Client ----

export interface MusicBrainzClientOptions {
  db: Db;
  /** From MB_CONTACT_URL in .env. MusicBrainz requires a way to reach the maintainer. */
  contactUrl: string;
  fetch?: typeof fetch;
  now?: () => number;
  sleep?: Sleep;
}

export type MusicBrainzClient = ReturnType<typeof createMusicBrainzClient>;

export function createMusicBrainzClient(options: MusicBrainzClientOptions) {
  const { db, contactUrl } = options;
  const fetchFn = options.fetch ?? fetch;
  const now = options.now ?? Date.now;
  const sleep = options.sleep ?? realSleep;
  const schedule = createRateLimiter(1000, { now, sleep });
  const userAgent = `YearDialCurator/${CURATOR_VERSION} ( ${contactUrl} )`;

  async function request(url: string): Promise<unknown> {
    const cached = get<{ body: string; fetched_at: string }>(
      db,
      'SELECT body, fetched_at FROM mb_cache WHERE url = :url',
      { url },
    );
    if (cached && now() - Date.parse(cached.fetched_at) < CACHE_TTL_MS) {
      return JSON.parse(cached.body);
    }

    for (let attempt = 0; ; attempt += 1) {
      const response = await schedule(() =>
        fetchFn(url, { headers: { 'User-Agent': userAgent, Accept: 'application/json' } }),
      );
      if (response.status === 503 && attempt < MAX_RETRIES) {
        await sleep(FIRST_BACKOFF_MS * 2 ** attempt);
        continue;
      }
      if (!response.ok) {
        throw new MusicBrainzError(
          response.status === 503
            ? 'MusicBrainz is busy. Try again in a minute.'
            : `MusicBrainz answered ${response.status}.`,
          response.status,
        );
      }
      const body = await response.text();
      const data: unknown = JSON.parse(body);
      run(
        db,
        `INSERT INTO mb_cache (url, body, fetched_at) VALUES (:url, :body, :at)
         ON CONFLICT(url) DO UPDATE SET body = excluded.body, fetched_at = excluded.fetched_at`,
        { url, body, at: new Date(now()).toISOString() },
      );
      return data;
    }
  }

  function parse<T>(schema: z.ZodType<T>, data: unknown): T {
    const result = schema.safeParse(data);
    if (!result.success) throw new MusicBrainzError('Unexpected answer from MusicBrainz.', null);
    return result.data;
  }

  return {
    async searchRecordings(query: string): Promise<RecordingSummary[]> {
      const q = query.trim();
      if (!q) return [];
      const url = `${MB_BASE_URL}/recording?query=${encodeURIComponent(q)}&limit=25&fmt=json`;
      return parse(searchSchema, await request(url)).recordings.map(summarize);
    },

    async getRecording(mbid: string): Promise<MbRecording> {
      if (!/^[0-9a-f-]{36}$/.test(mbid)) throw new MusicBrainzError('Not a MusicBrainz id.', 400);
      const url = `${MB_BASE_URL}/recording/${mbid}?inc=releases+url-rels+artist-credits&fmt=json`;
      return parse(recordingSchema, await request(url));
    },
  };
}
