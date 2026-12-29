import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { categoryFileSchema, manifestSchema, matchesManifest } from '@year-dial/core';
import { afterEach, describe, expect, it } from 'vitest';
import type { SongInput } from '../shared/rules';
import { all, openDb, type Db } from './db';
import {
  HEADERS_FILE,
  listFiles,
  previewPublish,
  publish,
  sha256,
  type PublishTargets,
} from './publish';
import { createSong, setStatus, updateSong } from './songs';

const NOW = new Date('2027-01-15T10:00:00.000Z');
const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function targets(): PublishTargets {
  const dir = mkdtempSync(join(tmpdir(), 'publish-'));
  dirs.push(dir);
  return { site: join(dir, 'library-site'), seed: join(dir, 'seed') };
}

function input(overrides: Partial<SongInput> = {}): SongInput {
  return {
    title: 'Neon Skyline',
    artist: 'The Velvet Arcade',
    year: 1985,
    yearVerified: true,
    yearEvidence: null,
    mbid: null,
    notes: 'private note',
    links: {
      youtube: { url: 'https://www.youtube.com/watch?v=Ab3dE5gH7jK', source: 'manual' },
      spotify: { url: 'https://open.spotify.com/track/7GhIk7Il098yCjg4BQjzvb', source: 'manual' },
    },
    categories: ['eighties'],
    ...overrides,
  };
}

function approved(db: Db, overrides: Partial<SongInput> = {}) {
  const song = createSong(db, input(overrides));
  return setStatus(db, song.id, 'approved');
}

const read = (root: string, file: string) => readFileSync(join(root, file), 'utf8');

describe('publish', () => {
  it('writes schema-valid files whose sha256 matches the manifest', () => {
    const db = openDb(':memory:');
    const a = approved(db, { mbid: '0b6a3f0e-1c1d-4d7e-9a51-2f3c4b5a6d70' });
    approved(db, { title: 'Paper Comets', categories: ['eighties', 'guilty'] });
    createSong(db, input({ title: 'Draft only' }));
    const t = targets();

    const result = publish(db, t, NOW);
    const site = join(t.site, 'v1');
    const manifest = manifestSchema.parse(JSON.parse(read(site, 'manifest.json')));
    expect(manifest).toMatchObject({
      schemaVersion: 1,
      libraryVersion: '2027.01.15-1',
      generatedAt: '2027-01-15T10:00:00Z',
    });
    expect(manifest.categories.map((c) => [c.id, c.version, c.songCount])).toEqual([
      ['guilty', 1, 1],
      ['eighties', 1, 2],
    ]);
    expect(result.empty).toEqual(['All-time classics', 'Animated movie songs']);

    for (const entry of manifest.categories) {
      const text = read(site, entry.file);
      const file = categoryFileSchema.parse(JSON.parse(text));
      expect(matchesManifest(entry, file, sha256(text))).toBe(true);
    }

    const eighties = JSON.parse(read(site, 'categories/eighties.1.json')) as {
      songs: Array<Record<string, unknown>>;
    };
    const song = eighties.songs.find((s) => s.id === a.id);
    // Only the published fields, links in the fixed service order, no notes or status.
    expect(Object.keys(song ?? {})).toEqual(['id', 'title', 'artist', 'year', 'links', 'mbid']);
    expect(Object.keys(song?.links as object)).toEqual(['spotify', 'youtube']);
    expect(eighties.songs.map((s) => s.title)).not.toContain('Draft only');

    expect(readFileSync(join(t.site, '_headers'), 'utf8')).toBe(HEADERS_FILE);
    expect(all(db, 'SELECT library_version FROM publishes')).toEqual([
      { library_version: '2027.01.15-1' },
    ]);
  });

  it('copies the same output into the seed library', () => {
    const db = openDb(':memory:');
    approved(db);
    const t = targets();
    publish(db, t, NOW);
    const site = join(t.site, 'v1');
    expect(listFiles(t.seed)).toEqual(listFiles(site));
    for (const file of listFiles(site)) expect(read(t.seed, file)).toBe(read(site, file));
  });

  it('gives identical output for the same data', () => {
    const t1 = targets();
    const t2 = targets();
    for (const t of [t1, t2]) {
      const db = openDb(':memory:');
      db.exec(`INSERT INTO songs (id, title, artist, year, year_verified, status, created_at, updated_at)
               VALUES ('s_aaaaaaaa', 'B side', 'Juniper Lane', 1990, 1, 'approved', 'x', 'x'),
                      ('s_bbbbbbbb', 'A side', 'Juniper Lane', 1991, 1, 'approved', 'x', 'x');
               INSERT INTO song_links (song_id, service, url, source) VALUES
                 ('s_aaaaaaaa', 'youtube', 'https://youtu.be/Ab3dE5gH7jK', 'manual'),
                 ('s_bbbbbbbb', 'youtube', 'https://youtu.be/Zz9yX8wV7uT', 'manual');
               INSERT INTO category_songs VALUES ('classics', 's_bbbbbbbb'), ('classics', 's_aaaaaaaa');`);
      publish(db, t, NOW);
    }
    const site1 = join(t1.site, 'v1');
    const site2 = join(t2.site, 'v1');
    expect(listFiles(site1)).toEqual(['categories/classics.1.json', 'manifest.json']);
    for (const file of listFiles(site1)) expect(read(site1, file)).toBe(read(site2, file));
    const songs = (
      JSON.parse(read(site1, 'categories/classics.1.json')) as { songs: Array<{ id: string }> }
    ).songs;
    expect(songs.map((s) => s.id)).toEqual(['s_aaaaaaaa', 's_bbbbbbbb']);
  });

  it('raises a version only for the category that changed', () => {
    const db = openDb(':memory:');
    const song = approved(db, { categories: ['eighties'] });
    approved(db, { title: 'Paper Comets', categories: ['guilty'] });
    const t = targets();
    publish(db, t, NOW);

    expect(previewPublish(db, t, NOW).hasChanges).toBe(false);
    expect(() => publish(db, t, NOW)).toThrow('Nothing changed since the last publish.');

    // Notes are not published, so editing them changes nothing.
    updateSong(db, song.id, input({ notes: 'another note' }));
    expect(previewPublish(db, t, NOW).hasChanges).toBe(false);

    updateSong(db, song.id, input({ year: 1984 }));
    const preview = previewPublish(db, t, NOW);
    expect(preview.categories.map((c) => [c.id, c.oldVersion, c.version])).toEqual([
      ['guilty', 1, 1],
      ['eighties', 1, 2],
    ]);
    expect(preview.categories[1]?.changed).toEqual(['Neon Skyline (The Velvet Arcade)']);

    const result = publish(db, t, NOW);
    expect(result.libraryVersion).toBe('2027.01.15-2');
    const site = join(t.site, 'v1');
    // The old version stays on the site for apps with an older manifest; the seed drops it.
    expect(listFiles(site)).toEqual([
      'categories/eighties.1.json',
      'categories/eighties.2.json',
      'categories/guilty.1.json',
      'manifest.json',
    ]);
    expect(listFiles(t.seed)).toEqual([
      'categories/eighties.2.json',
      'categories/guilty.1.json',
      'manifest.json',
    ]);
    expect(all(db, 'SELECT id, version FROM categories WHERE version > 0 ORDER BY id')).toEqual([
      { id: 'eighties', version: 2 },
      { id: 'guilty', version: 1 },
    ]);
  });

  it('reports removed songs when a song is retired', () => {
    const db = openDb(':memory:');
    approved(db);
    const second = approved(db, { title: 'Paper Comets' });
    const t = targets();
    publish(db, t, NOW);
    setStatus(db, second.id, 'retired');
    const preview = previewPublish(db, t, NOW);
    expect(preview.categories[0]).toMatchObject({
      version: 2,
      songCount: 1,
      removed: ['Paper Comets (The Velvet Arcade)'],
    });
  });

  it('refuses to publish an empty library', () => {
    const db = openDb(':memory:');
    const t = targets();
    expect(previewPublish(db, t, NOW).problems).toEqual([
      'There are no approved songs in any category yet.',
    ]);
    expect(() => publish(db, t, NOW)).toThrow('cannot be published');
    expect(listFiles(t.site)).toEqual([]);
  });

  it('counts approved songs that are in no category', () => {
    const db = openDb(':memory:');
    approved(db);
    approved(db, { title: 'Lost', categories: [] });
    expect(previewPublish(db, targets(), NOW).uncategorized).toBe(1);
  });

  it('refuses invalid data that bypassed the editor', () => {
    const db = openDb(':memory:');
    db.exec(`INSERT INTO songs (id, title, artist, year, year_verified, status, created_at, updated_at)
             VALUES ('s_aaaaaaaa', 'Broken', 'Juniper Lane', 1990, 1, 'approved', 'x', 'x');
             INSERT INTO song_links (song_id, service, url, source)
               VALUES ('s_aaaaaaaa', 'spotify', 'https://evil.example/track', 'manual');
             INSERT INTO category_songs VALUES ('classics', 's_aaaaaaaa');`);
    const t = targets();
    expect(previewPublish(db, t, NOW).problems).toEqual([
      'All-time classics, “Broken”: links.spotify not an allowed spotify link',
    ]);
    expect(() => publish(db, t, NOW)).toThrow('cannot be published');
    expect(listFiles(t.site)).toEqual([]);
  });
});

describe('publish API', () => {
  it('previews and publishes', async () => {
    const { buildApp } = await import('./app');
    const db = openDb(':memory:');
    approved(db);
    const app = buildApp({ db, musicBrainz: null, targets: targets() });
    const headers = { host: '127.0.0.1:5174' };
    const preview = await app.inject({ url: '/api/publish/preview', headers });
    expect(preview.json()).toMatchObject({ hasChanges: true, problems: [] });
    const done = await app.inject({ method: 'POST', url: '/api/publish', headers, payload: {} });
    expect(done.statusCode).toBe(200);
    const again = await app.inject({ method: 'POST', url: '/api/publish', headers, payload: {} });
    expect(again.statusCode).toBe(400);
  });
});
