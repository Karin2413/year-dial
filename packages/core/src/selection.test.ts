import { describe, expect, it } from 'vitest';
import type { CategoryFile, Song } from './schema';
import { buildPool, drawSongs, seededRng, type PlayedSong } from './selection';

// Invented fixture data: these are not real songs or links.
function song(n: number): Song {
  return {
    id: `s_${String(n).padStart(8, '0')}`,
    title: `Song ${n}`,
    artist: 'The Example Band',
    year: 1990,
    links: { youtube: 'https://youtu.be/abcDEF_-123' },
  };
}

function category(categoryId: string, songs: Song[]): CategoryFile {
  return { categoryId, version: 1, songs };
}

/** Played one day apart, in the order given. */
function played(songs: Song[]): PlayedSong[] {
  return songs.map((s, day) => ({
    songId: s.id,
    lastPlayedAt: new Date(Date.UTC(2027, 0, 1 + day)).toISOString(),
  }));
}

const pool = Array.from({ length: 30 }, (_, n) => song(n));
const ids = (songs: Song[]) => songs.map((s) => s.id);

describe('buildPool', () => {
  it('counts a song in two categories once', () => {
    const mixed = buildPool([
      category('classics', [song(1), song(2)]),
      category('eighties', [song(2), song(3)]),
    ]);
    expect(ids(mixed)).toEqual(ids([song(1), song(2), song(3)]));
  });

  it('leaves out songs without a usable link', () => {
    const none = { ...song(2), links: {} };
    const unsafe = { ...song(3), links: { spotify: 'javascript:alert(1)' } };
    expect(ids(buildPool([category('classics', [song(1), none, unsafe])]))).toEqual([song(1).id]);
  });
});

describe('drawSongs', () => {
  it('gives the same songs for the same seed', () => {
    const first = drawSongs(pool, [], 10, seededRng(42));
    expect(ids(drawSongs(pool, [], 10, seededRng(42)))).toEqual(ids(first));
    expect(ids(drawSongs(pool, [], 10, seededRng(43)))).not.toEqual(ids(first));
  });

  it('never repeats a song within a game', () => {
    for (let seed = 0; seed < 50; seed++) {
      expect(new Set(ids(drawSongs(pool, [], 20, seededRng(seed)))).size).toBe(20);
    }
  });

  it('leaves out recently played songs', () => {
    const recent = pool.slice(0, 10);
    for (let seed = 0; seed < 50; seed++) {
      const drawn = ids(drawSongs(pool, played(recent), 10, seededRng(seed)));
      expect(drawn.filter((id) => ids(recent).includes(id))).toEqual([]);
    }
  });

  it('brings back the oldest played songs when the pool runs low', () => {
    // 30 songs, 25 played: 5 unplayed plus the 15 oldest make up the 20 candidates.
    const history = played(pool.slice(0, 25));
    const allowed = ids([...pool.slice(0, 15), ...pool.slice(25)]);
    for (let seed = 0; seed < 50; seed++) {
      const drawn = ids(drawSongs(pool, history, 10, seededRng(seed)));
      expect(drawn).toHaveLength(10);
      expect(drawn.filter((id) => !allowed.includes(id))).toEqual([]);
    }
  });

  it('still fills a game when every song has been played', () => {
    expect(drawSongs(pool, played(pool), 10, seededRng(1))).toHaveLength(10);
  });

  it('ignores history for songs outside the pool', () => {
    const elsewhere = played([song(100), song(101)]);
    expect(drawSongs(pool, elsewhere, 30, seededRng(1))).toHaveLength(30);
  });

  it('returns the whole pool when it is too small', () => {
    const small = pool.slice(0, 3);
    expect(ids(drawSongs(small, [], 10, seededRng(1))).sort()).toEqual(ids(small));
  });

  it('returns nothing from an empty pool', () => {
    expect(drawSongs([], [], 10, seededRng(1))).toEqual([]);
  });

  it('does not change the pool it was given', () => {
    const copy = [...pool];
    drawSongs(copy, played(pool.slice(0, 5)), 10, seededRng(1));
    expect(copy).toEqual(pool);
  });
});

describe('seededRng', () => {
  it('stays between 0 and 1', () => {
    const rng = seededRng(7);
    for (let i = 0; i < 1000; i++) {
      const value = rng();
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });
});
