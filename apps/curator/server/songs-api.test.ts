import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { SongInput } from '../shared/rules';
import { buildApp } from './app';
import { openDb } from './db';
import { createMusicBrainzClient } from './musicbrainz';

const headers = { host: '127.0.0.1:5174' };
const NEON = '0b6a3f0e-1c1d-4d7e-9a51-2f3c4b5a6d70';
const SPOTIFY = 'https://open.spotify.com/track/7GhIk7Il098yCjg4BQjzvb';

function setup(withMusicBrainz = false) {
  const db = openDb(':memory:');
  const body = readFileSync(
    join(import.meta.dirname, '__fixtures__', 'recording-neon-skyline.json'),
    'utf8',
  );
  const musicBrainz = withMusicBrainz
    ? createMusicBrainzClient({
        db,
        contactUrl: 'https://example.test/contact',
        fetch: (() => Promise.resolve(new Response(body))) as unknown as typeof fetch,
        sleep: () => Promise.resolve(),
      })
    : null;
  return buildApp({ db, musicBrainz, targets: { site: 'unused', seed: 'unused' } });
}

function draft(overrides: Partial<SongInput> = {}): SongInput {
  return {
    title: ' Neon Skyline ',
    artist: 'The Velvet Arcade',
    year: 1985,
    yearVerified: false,
    yearEvidence: [{ releaseTitle: 'Neon Skyline', date: '1985-03-11' }],
    mbid: NEON,
    notes: '',
    links: {
      spotify: { url: SPOTIFY, source: 'musicbrainz' },
      youtube: { url: '', source: 'manual' },
    },
    categories: ['eighties', 'classics'],
    ...overrides,
  };
}

describe('songs API', () => {
  it('saves a draft, then approves it once the year is verified', async () => {
    const app = setup();
    const created = await app.inject({
      method: 'POST',
      url: '/api/songs',
      headers,
      payload: draft(),
    });
    expect(created.statusCode).toBe(201);
    const song = created.json<{ id: string; title: string; status: string; links: object }>();
    expect(song.id).toMatch(/^s_[a-z0-9]{8}$/);
    expect(song).toMatchObject({
      title: 'Neon Skyline',
      status: 'draft',
      categories: ['classics', 'eighties'],
      links: { spotify: { url: SPOTIFY, source: 'musicbrainz' } },
    });
    expect(song.links).not.toHaveProperty('youtube');

    const refused = await app.inject({
      method: 'POST',
      url: `/api/songs/${song.id}/status`,
      headers,
      payload: { status: 'approved' },
    });
    expect(refused.statusCode).toBe(400);
    expect(refused.json<{ problems: string[] }>().problems).toEqual([
      'Tick "Year verified" after checking the year.',
    ]);

    const updated = await app.inject({
      method: 'PUT',
      url: `/api/songs/${song.id}`,
      headers,
      payload: draft({ yearVerified: true }),
    });
    expect(updated.statusCode).toBe(200);

    const approved = await app.inject({
      method: 'POST',
      url: `/api/songs/${song.id}/status`,
      headers,
      payload: { status: 'approved' },
    });
    expect(approved.json()).toMatchObject({ status: 'approved', yearVerified: true });

    const categories = await app.inject({ url: '/api/categories', headers });
    expect(categories.json()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'eighties', approved: 1, drafts: 0 }),
        expect.objectContaining({ id: 'guilty', approved: 0, drafts: 0 }),
      ]),
    );
  });

  it('refuses invalid links and unknown categories', async () => {
    const app = setup();
    const badLink = await app.inject({
      method: 'POST',
      url: '/api/songs',
      headers,
      payload: draft({ links: { spotify: { url: 'https://evil.example/x', source: 'manual' } } }),
    });
    expect(badLink.statusCode).toBe(400);
    expect(badLink.json<{ problems: string[] }>().problems).toEqual([
      'The Spotify link is not an allowed link.',
    ]);

    const badCategory = await app.inject({
      method: 'POST',
      url: '/api/songs',
      headers,
      payload: draft({ categories: ['jazz'] }),
    });
    expect(badCategory.statusCode).toBe(400);
  });

  it('refuses a body in the wrong format', async () => {
    const app = setup();
    const response = await app.inject({
      method: 'POST',
      url: '/api/songs',
      headers,
      payload: { title: 'Only a title' },
    });
    expect(response.statusCode).toBe(400);
  });

  it('refuses the same recording twice', async () => {
    const app = setup();
    await app.inject({ method: 'POST', url: '/api/songs', headers, payload: draft() });
    const second = await app.inject({
      method: 'POST',
      url: '/api/songs',
      headers,
      payload: draft(),
    });
    expect(second.statusCode).toBe(409);
  });

  it('keeps an approved song valid', async () => {
    const app = setup();
    const { id } = (
      await app.inject({
        method: 'POST',
        url: '/api/songs',
        headers,
        payload: draft({ yearVerified: true }),
      })
    ).json<{ id: string }>();
    await app.inject({
      method: 'POST',
      url: `/api/songs/${id}/status`,
      headers,
      payload: { status: 'approved' },
    });
    const response = await app.inject({
      method: 'PUT',
      url: `/api/songs/${id}`,
      headers,
      payload: draft({ yearVerified: true, links: {} }),
    });
    expect(response.statusCode).toBe(400);
  });

  it('lists songs with filters', async () => {
    const app = setup();
    await app.inject({ method: 'POST', url: '/api/songs', headers, payload: draft() });
    await app.inject({
      method: 'POST',
      url: '/api/songs',
      headers,
      payload: draft({ title: 'Paper Comets', mbid: null, categories: ['guilty'] }),
    });
    const all = await app.inject({ url: '/api/songs', headers });
    expect(all.json()).toHaveLength(2);
    const eighties = await app.inject({ url: '/api/songs?category=eighties', headers });
    expect(eighties.json<Array<{ title: string; linkCount: number }>>()).toEqual([
      expect.objectContaining({ title: 'Neon Skyline', linkCount: 1 }),
    ]);
    const search = await app.inject({ url: '/api/songs?q=comets', headers });
    expect(search.json()).toHaveLength(1);
    const approved = await app.inject({ url: '/api/songs?status=approved', headers });
    expect(approved.json()).toEqual([]);
    const badStatus = await app.inject({ url: '/api/songs?status=lost', headers });
    expect(badStatus.statusCode).toBe(400);
  });

  it('answers 404 for an unknown song', async () => {
    const response = await setup().inject({ url: '/api/songs/s_missing0', headers });
    expect(response.statusCode).toBe(404);
  });
});

describe('MusicBrainz routes', () => {
  it('explain how to switch search on when there is no contact set', async () => {
    const app = setup(false);
    expect((await app.inject({ url: '/api/status', headers })).json()).toEqual({
      musicBrainz: false,
    });
    const response = await app.inject({ url: '/api/mb/search?q=neon', headers });
    expect(response.statusCode).toBe(400);
    expect(response.json<{ error: string }>().error).toContain('MB_CONTACT_URL');
  });

  it('return the suggestion, links and whether the song is already saved', async () => {
    const app = setup(true);
    const before = await app.inject({ url: `/api/mb/recording/${NEON}`, headers });
    expect(before.json()).toMatchObject({
      summary: { title: 'Neon Skyline', artist: 'The Velvet Arcade feat. Mira Solano' },
      suggestion: { year: 1985, source: 'official-release' },
      links: { spotify: SPOTIFY },
      existingSongId: null,
    });
    const { id } = (
      await app.inject({ method: 'POST', url: '/api/songs', headers, payload: draft() })
    ).json<{ id: string }>();
    const after = await app.inject({ url: `/api/mb/recording/${NEON}`, headers });
    expect(after.json()).toMatchObject({ existingSongId: id });
  });
});
