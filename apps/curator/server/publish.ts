/**
 * Publish (ARCHITECTURE.md §4, DATABASE.md §1). Exports approved songs per category to
 * `library-site/v1/` and copies the same output into the app's seed library.
 *
 * - A category's version goes up only when its songs changed since the last publish.
 * - Categories without approved songs are left out of the manifest.
 * - Everything is validated with the `packages/core` schemas before anything is written.
 */
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import {
  categoryFileSchema,
  findConflictingSongIds,
  manifestSchema,
  MUSIC_SERVICES,
  SCHEMA_VERSION,
  type CategoryFile,
  type Manifest,
  type ManifestCategory,
  type MusicService,
  type Song,
} from '@year-dial/core';
import { all, get, run, transaction, type Db } from './db';
import { BadRequestError } from './errors';

export interface PublishTargets {
  /** The Cloudflare Pages output folder, `library-site`. Files go under `v1/`. */
  site: string;
  /** The app's bundled seed library, `apps/mobile/assets/library`. */
  seed: string;
}

export interface CategoryDiff {
  id: string;
  title: string;
  oldVersion: number;
  version: number;
  songCount: number;
  added: string[];
  removed: string[];
  changed: string[];
}

export interface PublishPreview {
  /** False when publishing now would write exactly what is already there. */
  hasChanges: boolean;
  /** The libraryVersion a publish now would get. */
  libraryVersion: string;
  categories: CategoryDiff[];
  /** Categories left out because they have no approved songs. */
  empty: string[];
  /** Approved songs in no category, which are therefore not published. */
  uncategorized: number;
  /** Validation problems. Publishing is refused while there are any. */
  problems: string[];
}

export interface PublishResult extends PublishPreview {
  files: string[];
}

export const HEADERS_FILE = `# Written by the curator on publish (ARCHITECTURE.md §5). Do not edit by hand.
/*
  X-Content-Type-Options: nosniff
/v1/manifest.json
  Cache-Control: public, max-age=300
/v1/categories/*
  Cache-Control: public, max-age=31536000, immutable
`;

/** The exact text written for a JSON file: 2-space indent and a final newline. */
export function toJson(value: unknown): string {
  return `${JSON.stringify(value, null, 2)}\n`;
}

export function sha256(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

interface Plan {
  preview: PublishPreview;
  files: CategoryFile[];
  manifest: Manifest;
}

interface CategoryRow {
  id: string;
  title: string;
  description: string;
  pack_id: string | null;
  version: number;
}

function approvedSongs(db: Db, categoryId: string): Song[] {
  const rows = all<{
    id: string;
    title: string;
    artist: string;
    year: number;
    mbid: string | null;
  }>(
    db,
    `SELECT s.id, s.title, s.artist, s.year, s.mbid FROM songs s
     JOIN category_songs c ON c.song_id = s.id
     WHERE c.category_id = :categoryId AND s.status = 'approved'
     ORDER BY s.id`,
    { categoryId },
  );
  return rows.map((row) => {
    const stored = new Map(
      all<{ service: MusicService; url: string }>(
        db,
        'SELECT service, url FROM song_links WHERE song_id = :id',
        { id: row.id },
      ).map((link) => [link.service, link.url]),
    );
    // Fixed key order keeps the output identical between runs.
    const links: Song['links'] = {};
    for (const service of MUSIC_SERVICES) {
      const url = stored.get(service);
      if (url) links[service] = url;
    }
    return {
      id: row.id,
      title: row.title,
      artist: row.artist,
      year: row.year,
      links,
      ...(row.mbid ? { mbid: row.mbid } : {}),
    };
  });
}

function readJson(path: string): unknown {
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as unknown;
  } catch {
    return null;
  }
}

function previousSongs(targets: PublishTargets, id: string, version: number): Song[] | null {
  if (version < 1) return null;
  const parsed = categoryFileSchema.safeParse(
    readJson(join(targets.site, 'v1', 'categories', `${id}.${version}.json`)),
  );
  return parsed.success ? parsed.data.songs : null;
}

function nextLibraryVersion(db: Db, now: Date): string {
  const day = now.toISOString().slice(0, 10).replaceAll('-', '.');
  const count = get<{ n: number }>(
    db,
    'SELECT COUNT(*) AS n FROM publishes WHERE library_version LIKE :prefix',
    { prefix: `${day}-%` },
  );
  return `${day}-${(count?.n ?? 0) + 1}`;
}

/** Works out what a publish would write, without writing anything. */
function plan(db: Db, targets: PublishTargets, now: Date): Plan {
  const problems: string[] = [];
  const categories: CategoryDiff[] = [];
  const empty: string[] = [];
  const files: CategoryFile[] = [];
  const entries: ManifestCategory[] = [];
  let fileChanged = false;

  for (const category of all<CategoryRow>(
    db,
    'SELECT id, title, description, pack_id, version FROM categories ORDER BY sort_order',
  )) {
    const songs = approvedSongs(db, category.id);
    if (songs.length === 0) {
      empty.push(category.title);
      continue;
    }
    const before = previousSongs(targets, category.id, category.version);
    const same = before !== null && toJson(before) === toJson(songs);
    const version = same ? category.version : category.version + 1;
    if (!same) fileChanged = true;

    const old = new Map((before ?? []).map((song) => [song.id, toJson(song)]));
    const current = new Map(songs.map((song) => [song.id, toJson(song)]));
    const titleOf = (song: Song) => `${song.title} (${song.artist})`;
    categories.push({
      id: category.id,
      title: category.title,
      oldVersion: category.version,
      version,
      songCount: songs.length,
      added: songs.filter((song) => !old.has(song.id)).map(titleOf),
      removed: (before ?? []).filter((song) => !current.has(song.id)).map(titleOf),
      changed: songs
        .filter((song) => old.has(song.id) && old.get(song.id) !== current.get(song.id))
        .map(titleOf),
    });

    const file = { categoryId: category.id, version, songs };
    const checked = categoryFileSchema.safeParse(file);
    if (!checked.success) {
      for (const issue of checked.error.issues) {
        const song = songs[Number(issue.path[1])];
        problems.push(
          `${category.title}${song ? `, “${song.title}”` : ''}: ${issue.path.slice(2).join('.') || 'file'} ${issue.message}`,
        );
      }
    }
    files.push(file);
    entries.push({
      id: category.id,
      title: category.title,
      description: category.description,
      version,
      songCount: songs.length,
      packId: category.pack_id,
      file: `categories/${category.id}.${version}.json`,
      sha256: sha256(toJson(file)),
    });
  }

  for (const id of findConflictingSongIds(files)) {
    problems.push(`Song ${id} differs between categories.`);
  }
  if (entries.length === 0) problems.push('There are no approved songs in any category yet.');

  const libraryVersion = nextLibraryVersion(db, now);
  const manifest: Manifest = {
    schemaVersion: SCHEMA_VERSION,
    libraryVersion,
    generatedAt: now.toISOString().replace(/\.\d{3}Z$/, 'Z'),
    categories: entries,
  };
  const checkedManifest = manifestSchema.safeParse(manifest);
  if (!checkedManifest.success) {
    problems.push(...checkedManifest.error.issues.map((issue) => `Manifest: ${issue.message}`));
  }

  // The manifest also changes when a title, description or pack changes.
  const previous = manifestSchema.safeParse(readJson(join(targets.site, 'v1', 'manifest.json')));
  const manifestChanged =
    !previous.success || toJson(previous.data.categories) !== toJson(manifest.categories);
  const seedMissing = !existsSync(join(targets.seed, 'manifest.json'));

  const uncategorized =
    get<{ n: number }>(
      db,
      `SELECT COUNT(*) AS n FROM songs s WHERE s.status = 'approved'
       AND NOT EXISTS (SELECT 1 FROM category_songs c WHERE c.song_id = s.id)`,
    )?.n ?? 0;

  return {
    preview: {
      hasChanges: fileChanged || manifestChanged || seedMissing,
      libraryVersion,
      categories,
      empty,
      uncategorized,
      problems,
    },
    files,
    manifest,
  };
}

export function previewPublish(db: Db, targets: PublishTargets, now = new Date()): PublishPreview {
  return plan(db, targets, now).preview;
}

/** Writes a file through a temporary name, so a crash never leaves half a file behind. */
function writeAtomic(path: string, text: string): void {
  mkdirSync(dirname(path), { recursive: true });
  const temporary = `${path}.tmp`;
  writeFileSync(temporary, text, 'utf8');
  renameSync(temporary, path);
}

/** Writes the library. Category files first, the manifest last. Returns the written paths. */
function writeLibrary(root: string, files: CategoryFile[], manifest: Manifest): string[] {
  const written: string[] = [];
  for (const file of files) {
    const path = join(root, 'categories', `${file.categoryId}.${file.version}.json`);
    writeAtomic(path, toJson(file));
    written.push(path);
  }
  const path = join(root, 'manifest.json');
  writeAtomic(path, toJson(manifest));
  written.push(path);
  return written;
}

export function publish(db: Db, targets: PublishTargets, now = new Date()): PublishResult {
  const { preview, files, manifest } = plan(db, targets, now);
  if (preview.problems.length > 0) {
    throw new BadRequestError('The library cannot be published.', preview.problems);
  }
  if (!preview.hasChanges) throw new BadRequestError('Nothing changed since the last publish.');

  const site = join(targets.site, 'v1');
  // Old category versions stay on the site: apps with an older manifest may still fetch them.
  const written = writeLibrary(site, files, manifest);
  writeAtomic(join(targets.site, '_headers'), HEADERS_FILE);
  written.push(join(targets.site, '_headers'));

  // The seed holds only the current versions, to keep the app small.
  rmSync(join(targets.seed, 'categories'), { recursive: true, force: true });
  written.push(...writeLibrary(targets.seed, files, manifest));

  // Read back what was written: the hashes must match the manifest.
  for (const entry of manifest.categories) {
    for (const root of [site, targets.seed]) {
      const text = readFileSync(join(root, entry.file), 'utf8');
      if (sha256(text) !== entry.sha256) {
        throw new Error(`The written file ${entry.file} does not match its sha256.`);
      }
    }
  }

  const summary = preview.categories
    .map(
      (c) =>
        `${c.id} v${c.version} (${c.songCount} songs, +${c.added.length} −${c.removed.length} ~${c.changed.length})`,
    )
    .join('; ');
  transaction(db, () => {
    for (const entry of manifest.categories) {
      run(db, 'UPDATE categories SET version = :version WHERE id = :id', {
        id: entry.id,
        version: entry.version,
      });
    }
    run(
      db,
      'INSERT INTO publishes (library_version, published_at, summary) VALUES (:v, :at, :summary)',
      { v: manifest.libraryVersion, at: manifest.generatedAt, summary },
    );
  });

  return { ...preview, files: written };
}

/** Lists files under a folder, relative and with forward slashes. Used by tests. */
export function listFiles(root: string, prefix = ''): string[] {
  if (!existsSync(root)) return [];
  return readdirSync(root, { withFileTypes: true })
    .flatMap((entry) =>
      entry.isDirectory()
        ? listFiles(join(root, entry.name), `${prefix}${entry.name}/`)
        : [`${prefix}${entry.name}`],
    )
    .sort();
}
