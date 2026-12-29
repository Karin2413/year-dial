/** Song storage in the curator DB. */
import { randomInt } from 'node:crypto';
import { MUSIC_SERVICES, type MusicService } from '@year-dial/core';
import { z } from 'zod';
import {
  approvalProblems,
  saveProblems,
  type LinkSource,
  type SongInput,
  type SongStatus,
} from '../shared/rules';
import { BadRequestError, ConflictError, NotFoundError } from './errors';
import { all, get, run, transaction, type Db } from './db';

export interface SongRecord extends SongInput {
  id: string;
  status: SongStatus;
  createdAt: string;
  updatedAt: string;
}

export interface SongListItem {
  id: string;
  title: string;
  artist: string;
  year: number | null;
  yearVerified: boolean;
  status: SongStatus;
  linkCount: number;
  categories: string[];
  updatedAt: string;
}

const linkInputSchema = z.object({
  url: z.string(),
  source: z.enum(['musicbrainz', 'manual']),
});

export const songInputSchema = z.object({
  title: z.string(),
  artist: z.string(),
  year: z.number().nullable(),
  yearVerified: z.boolean(),
  yearEvidence: z.unknown(),
  mbid: z
    .string()
    .regex(/^[0-9a-f-]{36}$/)
    .nullable(),
  notes: z.string().max(2000),
  links: z.partialRecord(z.enum(MUSIC_SERVICES), linkInputSchema),
  categories: z.array(z.string()),
});

/** Parses a request body. Answers 400 with the problems when it does not fit. */
export function parseSongInput(body: unknown): SongInput {
  const result = songInputSchema.safeParse(body);
  if (!result.success) throw new BadRequestError('The song data is not in the expected format.');
  return result.data;
}

const ID_CHARS = 'abcdefghijklmnopqrstuvwxyz0123456789';

export function newSongId(db: Db): string {
  for (;;) {
    let id = 's_';
    for (let i = 0; i < 8; i += 1) id += ID_CHARS[randomInt(ID_CHARS.length)];
    if (!get(db, 'SELECT 1 FROM songs WHERE id = :id', { id })) return id;
  }
}

function clean(input: SongInput): SongInput {
  const links: SongInput['links'] = {};
  for (const service of MUSIC_SERVICES) {
    const link = input.links[service];
    const url = link?.url.trim();
    if (link && url) links[service] = { url, source: link.source };
  }
  return {
    ...input,
    title: input.title.trim(),
    artist: input.artist.trim(),
    notes: input.notes.trim(),
    links,
    categories: [...new Set(input.categories)].sort(),
  };
}

function checkCategories(db: Db, categories: string[]): void {
  const known = new Set(all<{ id: string }>(db, 'SELECT id FROM categories').map((c) => c.id));
  const unknown = categories.filter((id) => !known.has(id));
  if (unknown.length > 0) throw new BadRequestError(`Unknown category: ${unknown.join(', ')}.`);
}

function checkMbid(db: Db, mbid: string | null, ownId: string | null): void {
  if (!mbid) return;
  const existing = get<{ id: string; title: string }>(
    db,
    'SELECT id, title FROM songs WHERE mbid = :mbid',
    { mbid },
  );
  if (existing && existing.id !== ownId) {
    throw new ConflictError(`This recording is already in the library as "${existing.title}".`);
  }
}

function writeChildren(db: Db, id: string, song: SongInput, now: string): void {
  const previous = new Map(
    all<{ service: MusicService; url: string; last_checked_at: string | null }>(
      db,
      'SELECT service, url, last_checked_at FROM song_links WHERE song_id = :id',
      { id },
    ).map((link) => [link.service, link]),
  );
  run(db, 'DELETE FROM song_links WHERE song_id = :id', { id });
  for (const service of MUSIC_SERVICES) {
    const link = song.links[service];
    if (!link) continue;
    const old = previous.get(service);
    // A link counts as checked when the curator saves it; keep the date if it did not change.
    const checked = old?.url === link.url ? (old.last_checked_at ?? now) : now;
    run(
      db,
      `INSERT INTO song_links (song_id, service, url, source, last_checked_at)
       VALUES (:id, :service, :url, :source, :checked)`,
      { id, service, url: link.url, source: link.source, checked },
    );
  }
  run(db, 'DELETE FROM category_songs WHERE song_id = :id', { id });
  for (const category of song.categories) {
    run(db, 'INSERT INTO category_songs (category_id, song_id) VALUES (:category, :id)', {
      category,
      id,
    });
  }
}

function songParams(song: SongInput) {
  return {
    title: song.title,
    artist: song.artist,
    year: song.year,
    verified: song.yearVerified ? 1 : 0,
    evidence:
      song.yearEvidence === null || song.yearEvidence === undefined
        ? null
        : JSON.stringify(song.yearEvidence),
    mbid: song.mbid,
    notes: song.notes || null,
  };
}

export function createSong(db: Db, input: SongInput, now = new Date().toISOString()): SongRecord {
  const song = clean(input);
  const problems = saveProblems(song);
  if (problems.length > 0) throw new BadRequestError('The song cannot be saved.', problems);
  checkCategories(db, song.categories);
  checkMbid(db, song.mbid, null);
  const id = newSongId(db);
  transaction(db, () => {
    run(
      db,
      `INSERT INTO songs (id, title, artist, year, year_verified, year_evidence, mbid, notes,
                          created_at, updated_at)
       VALUES (:id, :title, :artist, :year, :verified, :evidence, :mbid, :notes, :now, :now)`,
      { id, now, ...songParams(song) },
    );
    writeChildren(db, id, song, now);
  });
  return getSong(db, id);
}

export function updateSong(
  db: Db,
  id: string,
  input: SongInput,
  now = new Date().toISOString(),
): SongRecord {
  const existing = getSong(db, id);
  const song = clean(input);
  const problems = existing.status === 'approved' ? approvalProblems(song) : saveProblems(song);
  if (problems.length > 0) {
    const message =
      existing.status === 'approved'
        ? 'An approved song must keep passing the approval rules. Move it back to draft first.'
        : 'The song cannot be saved.';
    throw new BadRequestError(message, problems);
  }
  checkCategories(db, song.categories);
  checkMbid(db, song.mbid, id);
  transaction(db, () => {
    run(
      db,
      `UPDATE songs SET title = :title, artist = :artist, year = :year,
         year_verified = :verified, year_evidence = :evidence, mbid = :mbid, notes = :notes,
         updated_at = :now
       WHERE id = :id`,
      { id, now, ...songParams(song) },
    );
    writeChildren(db, id, song, now);
  });
  return getSong(db, id);
}

export function setStatus(
  db: Db,
  id: string,
  status: SongStatus,
  now = new Date().toISOString(),
): SongRecord {
  const song = getSong(db, id);
  if (status === 'approved') {
    const problems = approvalProblems(song);
    if (problems.length > 0) throw new BadRequestError('The song cannot be approved.', problems);
  }
  run(db, 'UPDATE songs SET status = :status, updated_at = :now WHERE id = :id', {
    id,
    status,
    now,
  });
  return getSong(db, id);
}

interface SongRow {
  id: string;
  title: string;
  artist: string;
  year: number | null;
  year_verified: number;
  year_evidence: string | null;
  mbid: string | null;
  status: SongStatus;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export function getSong(db: Db, id: string): SongRecord {
  const row = get<SongRow>(db, 'SELECT * FROM songs WHERE id = :id', { id });
  if (!row) throw new NotFoundError('Song not found.');
  const links: SongInput['links'] = {};
  for (const link of all<{ service: MusicService; url: string; source: LinkSource }>(
    db,
    'SELECT service, url, source FROM song_links WHERE song_id = :id',
    { id },
  )) {
    links[link.service] = { url: link.url, source: link.source };
  }
  const categories = all<{ category_id: string }>(
    db,
    'SELECT category_id FROM category_songs WHERE song_id = :id ORDER BY category_id',
    { id },
  ).map((c) => c.category_id);
  return {
    id: row.id,
    title: row.title,
    artist: row.artist,
    year: row.year,
    yearVerified: row.year_verified === 1,
    yearEvidence: row.year_evidence === null ? null : (JSON.parse(row.year_evidence) as unknown),
    mbid: row.mbid,
    notes: row.notes ?? '',
    status: row.status,
    links,
    categories,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function listSongs(
  db: Db,
  filter: {
    category?: string | undefined;
    status?: SongStatus | undefined;
    q?: string | undefined;
  },
): SongListItem[] {
  const rows = all<{
    id: string;
    title: string;
    artist: string;
    year: number | null;
    year_verified: number;
    status: SongStatus;
    updated_at: string;
    link_count: number;
    categories: string | null;
  }>(
    db,
    `SELECT s.id, s.title, s.artist, s.year, s.year_verified, s.status, s.updated_at,
       (SELECT COUNT(*) FROM song_links l WHERE l.song_id = s.id) AS link_count,
       (SELECT GROUP_CONCAT(category_id, ',') FROM
          (SELECT category_id FROM category_songs c WHERE c.song_id = s.id ORDER BY category_id)
       ) AS categories
     FROM songs s
     WHERE (:category IS NULL OR EXISTS
              (SELECT 1 FROM category_songs c WHERE c.song_id = s.id AND c.category_id = :category))
       AND (:status IS NULL OR s.status = :status)
       AND (:q IS NULL OR s.title LIKE :q OR s.artist LIKE :q)
     ORDER BY s.updated_at DESC, s.id`,
    {
      category: filter.category ?? null,
      status: filter.status ?? null,
      q: filter.q?.trim() ? `%${filter.q.trim()}%` : null,
    },
  );
  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    artist: row.artist,
    year: row.year,
    yearVerified: row.year_verified === 1,
    status: row.status,
    linkCount: row.link_count,
    categories: row.categories ? row.categories.split(',') : [],
    updatedAt: row.updated_at,
  }));
}

export interface CategorySummary {
  id: string;
  title: string;
  description: string;
  version: number;
  approved: number;
  drafts: number;
}

export function categorySummaries(db: Db): CategorySummary[] {
  return all<CategorySummary>(
    db,
    `SELECT c.id, c.title, c.description, c.version,
       (SELECT COUNT(*) FROM category_songs cs JOIN songs s ON s.id = cs.song_id
          WHERE cs.category_id = c.id AND s.status = 'approved') AS approved,
       (SELECT COUNT(*) FROM category_songs cs JOIN songs s ON s.id = cs.song_id
          WHERE cs.category_id = c.id AND s.status = 'draft') AS drafts
     FROM categories c ORDER BY c.sort_order`,
  );
}

export function songIdForMbid(db: Db, mbid: string): string | null {
  return get<{ id: string }>(db, 'SELECT id FROM songs WHERE mbid = :mbid', { mbid })?.id ?? null;
}
