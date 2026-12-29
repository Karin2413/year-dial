import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  categoryFileSchema,
  findConflictingSongIds,
  manifestSchema,
  matchesManifest,
  songSchema,
} from './schema';

// Invented fixture data: these are not real songs or links.
const song = {
  id: 's_7f3c9a1e',
  title: 'Paper Lanterns',
  artist: 'The Example Band',
  year: 1987,
  links: { spotify: 'https://open.spotify.com/track/0000000000000000000000' },
};

const categoryFile = { categoryId: 'classics', version: 3, songs: [song] };

const entry = {
  id: 'classics',
  title: 'All-time classics',
  description: 'The hits everyone knows',
  version: 3,
  songCount: 1,
  packId: null,
  file: 'categories/classics.3.json',
  sha256: 'a'.repeat(64),
};

const manifest = {
  schemaVersion: 1,
  libraryVersion: '2027.01.15-1',
  generatedAt: '2027-01-15T10:00:00Z',
  categories: [entry],
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2027-01-15T10:00:00Z'));
});
afterEach(() => vi.useRealTimers());

describe('songSchema', () => {
  it('accepts a valid song', () => {
    expect(songSchema.parse(song)).toEqual(song);
  });

  it('accepts all four services and an mbid', () => {
    const full = {
      ...song,
      mbid: '123e4567-e89b-42d3-a456-426614174000',
      links: {
        spotify: 'https://open.spotify.com/track/0000000000000000000000',
        youtubeMusic: 'https://music.youtube.com/watch?v=00000000000',
        appleMusic: 'https://music.apple.com/nl/album/example/1',
        youtube: 'https://youtu.be/00000000000',
      },
    };
    expect(songSchema.parse(full)).toEqual(full);
  });

  it.each([1900, 2027])('accepts the boundary year %i', (year) => {
    expect(songSchema.safeParse({ ...song, year }).success).toBe(true);
  });

  it.each([
    ['an id without prefix', { id: '7f3c9a1e00' }],
    ['an id with uppercase', { id: 's_7F3C9A1E' }],
    ['a short id', { id: 's_123' }],
    ['a year before 1900', { year: 1899 }],
    ['a future year', { year: 2028 }],
    ['a fractional year', { year: 1987.5 }],
    ['a year as text', { year: '1987' }],
    ['a missing year', { year: undefined }],
    ['an empty title', { title: '' }],
    ['a title over 200 characters', { title: 'x'.repeat(201) }],
    ['an untrimmed title', { title: ' Paper Lanterns' }],
    ['an empty artist', { artist: '' }],
    ['an untrimmed artist', { artist: 'The Example Band ' }],
    ['no links', { links: {} }],
    ['only an unknown service', { links: { other: 'https://example.com/1' } }],
    ['an http link', { links: { spotify: 'http://open.spotify.com/track/1' } }],
    ['a javascript link', { links: { spotify: 'javascript:alert(1)' } }],
    ['an intent link', { links: { spotify: 'intent://scan/#Intent;end' } }],
    ['a link on another host', { links: { spotify: 'https://example.com/track/1' } }],
    [
      'a link filed under the wrong service',
      { links: { youtube: 'https://open.spotify.com/track/0000000000000000000000' } },
    ],
    ['a link that is not a URL', { links: { spotify: 'open.spotify.com' } }],
    ['an invalid mbid', { mbid: 'not-a-uuid' }],
  ])('rejects %s', (_label, change) => {
    expect(songSchema.safeParse({ ...song, ...change }).success).toBe(false);
  });

  it('drops unknown services when a known one is present', () => {
    const parsed = songSchema.parse({
      ...song,
      links: { ...song.links, other: 'https://example.com/1' },
    });
    expect(parsed.links).toEqual(song.links);
  });
});

describe('categoryFileSchema', () => {
  it('accepts a valid file', () => {
    expect(categoryFileSchema.parse(categoryFile)).toEqual(categoryFile);
  });

  it.each([
    ['an invalid category id', { categoryId: '80s' }],
    ['version 0', { version: 0 }],
    ['duplicate song ids', { songs: [song, song] }],
    ['an invalid song', { songs: [{ ...song, year: 1 }] }],
  ])('rejects %s', (_label, change) => {
    expect(categoryFileSchema.safeParse({ ...categoryFile, ...change }).success).toBe(false);
  });
});

describe('manifestSchema', () => {
  it('accepts a valid manifest', () => {
    expect(manifestSchema.parse(manifest)).toEqual(manifest);
  });

  it('accepts a paid category', () => {
    const paid = { ...manifest, categories: [{ ...entry, packId: 'summer' }] };
    expect(manifestSchema.safeParse(paid).success).toBe(true);
  });

  it.each([
    ['an unknown schema version', { schemaVersion: 2 }],
    ['an empty library version', { libraryVersion: '' }],
    ['a bad timestamp', { generatedAt: '15 January 2027' }],
    ['duplicate category ids', { categories: [entry, entry] }],
  ])('rejects %s', (_label, change) => {
    expect(manifestSchema.safeParse({ ...manifest, ...change }).success).toBe(false);
  });

  it.each([
    ['a short sha256', { sha256: 'abc' }],
    ['a negative song count', { songCount: -1 }],
    ['a missing packId', { packId: undefined }],
    ['a path outside categories', { file: '../secret.json' }],
    ['a file for another version', { file: 'categories/classics.2.json' }],
    ['an absolute URL as file', { file: 'https://example.com/classics.3.json' }],
  ])('rejects an entry with %s', (_label, change) => {
    const changed = { ...manifest, categories: [{ ...entry, ...change }] };
    expect(manifestSchema.safeParse(changed).success).toBe(false);
  });
});

describe('matchesManifest', () => {
  const file = categoryFileSchema.parse(categoryFile);

  it('accepts a matching file, ignoring hash letter case', () => {
    expect(matchesManifest(entry, file, 'A'.repeat(64))).toBe(true);
  });

  it('rejects a sha256 mismatch', () => {
    expect(matchesManifest(entry, file, 'b'.repeat(64))).toBe(false);
  });

  it.each([
    ['category', { id: 'guilty' }],
    ['version', { version: 4 }],
    ['song count', { songCount: 2 }],
  ])('rejects a different %s', (_label, change) => {
    expect(matchesManifest({ ...entry, ...change }, file, entry.sha256)).toBe(false);
  });
});

describe('findConflictingSongIds', () => {
  const first = categoryFileSchema.parse(categoryFile);

  it('allows the same song in two categories', () => {
    const second = { ...first, categoryId: 'eighties' };
    expect(findConflictingSongIds([first, second])).toEqual([]);
  });

  it('reports an id that describes two different songs', () => {
    const second = categoryFileSchema.parse({
      ...categoryFile,
      categoryId: 'eighties',
      songs: [{ ...song, year: 1988 }],
    });
    expect(findConflictingSongIds([first, second])).toEqual([song.id]);
  });
});
