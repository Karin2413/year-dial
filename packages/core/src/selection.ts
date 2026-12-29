/** Which songs a game plays (ARCHITECTURE.md §3.4). */
import { MUSIC_SERVICES, pickLink } from './links';
import type { CategoryFile, Song } from './schema';

/** Returns a number from 0 up to, but not including, 1. */
export type Rng = () => number;

export interface PlayedSong {
  songId: string;
  /** ISO 8601 timestamp, so that text order is time order. */
  lastPlayedAt: string;
}

/**
 * The songs that can be played from the chosen categories. Pass one category file, or all of
 * them for "Mix everything". A song in several categories counts once.
 */
export function buildPool(categories: readonly CategoryFile[]): Song[] {
  const pool = new Map<string, Song>();
  for (const song of categories.flatMap((category) => category.songs)) {
    // Any allowed link will do: pickLink falls back from the preferred service.
    if (pickLink(song, MUSIC_SERVICES[0]) !== null) pool.set(song.id, song);
  }
  return [...pool.values()];
}

/**
 * Picks `count` different songs, or the whole pool if it is smaller.
 *
 * Recently played songs are left out. When fewer than `count * 2` unplayed songs remain, the
 * ones played longest ago become available again, just enough to reach that number.
 */
export function drawSongs(
  pool: readonly Song[],
  history: readonly PlayedSong[],
  count: number,
  rng: Rng,
): Song[] {
  const playedAt = new Map(history.map((entry) => [entry.songId, entry.lastPlayedAt]));
  const candidates = pool.filter((song) => !playedAt.has(song.id));
  const oldestFirst = pool
    .filter((song) => playedAt.has(song.id))
    .sort((a, b) => (playedAt.get(a.id) ?? '').localeCompare(playedAt.get(b.id) ?? ''));
  candidates.push(...oldestFirst.slice(0, Math.max(0, count * 2 - candidates.length)));

  const drawn: Song[] = [];
  while (drawn.length < count && candidates.length > 0) {
    drawn.push(...candidates.splice(Math.floor(rng() * candidates.length), 1));
  }
  return drawn;
}

/** A repeatable random generator (mulberry32). Not for anything security related. */
export function seededRng(seed: number): Rng {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
