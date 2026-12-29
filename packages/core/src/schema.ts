/**
 * Published library format (DATABASE.md §1). The curator validates with these schemas on
 * publish and the app validates again on download.
 *
 * Links are only checked for `https:` here. The per-service host allow-list (SECURITY.md §3)
 * is added in T1.2 (`links.ts`).
 */
import { z } from 'zod';

export const MUSIC_SERVICES = ['spotify', 'youtubeMusic', 'appleMusic', 'youtube'] as const;
export type MusicService = (typeof MUSIC_SERVICES)[number];

export const SCHEMA_VERSION = 1;
export const MIN_YEAR = 1900;

const songId = z.string().regex(/^s_[a-z0-9]{8}$/);
const categoryId = z.string().regex(/^[a-z][a-z0-9-]{1,30}$/);
const sha256 = z.string().regex(/^[a-f0-9]{64}$/);
const version = z.int().min(1);

const trimmedText = z
  .string()
  .min(1)
  .max(200)
  .refine((value) => value === value.trim(), 'must not start or end with whitespace');

const year = z
  .int()
  .min(MIN_YEAR)
  .refine((value) => value <= new Date().getUTCFullYear(), 'must not be in the future');

const httpsUrl = z.url({ protocol: /^https$/ });

// Unknown services are dropped, so an older app can read a library that added one.
const links = z
  .object({
    spotify: httpsUrl.optional(),
    youtubeMusic: httpsUrl.optional(),
    appleMusic: httpsUrl.optional(),
    youtube: httpsUrl.optional(),
  })
  .refine(
    (value) => MUSIC_SERVICES.some((service) => value[service] !== undefined),
    'needs at least one link',
  );

export const songSchema = z.object({
  id: songId,
  title: trimmedText,
  artist: trimmedText,
  year,
  links,
  mbid: z.uuid().optional(),
});

export const categoryFileSchema = z
  .object({
    categoryId,
    version,
    songs: z.array(songSchema),
  })
  .refine((file) => !hasDuplicates(file.songs.map((song) => song.id)), {
    message: 'song ids must be unique within a category',
    path: ['songs'],
  });

export const manifestCategorySchema = z
  .object({
    id: categoryId,
    title: trimmedText,
    description: trimmedText,
    version,
    songCount: z.int().min(0),
    packId: z.string().min(1).nullable(),
    file: z.string(),
    sha256,
  })
  // The path is fully determined by id and version, which also rules out path traversal.
  .refine((entry) => entry.file === `categories/${entry.id}.${entry.version}.json`, {
    message: 'file must be categories/<id>.<version>.json',
    path: ['file'],
  });

export const manifestSchema = z
  .object({
    schemaVersion: z.literal(SCHEMA_VERSION),
    libraryVersion: z.string().min(1),
    generatedAt: z.iso.datetime(),
    categories: z.array(manifestCategorySchema),
  })
  .refine((manifest) => !hasDuplicates(manifest.categories.map((category) => category.id)), {
    message: 'category ids must be unique',
    path: ['categories'],
  });

export type Song = z.infer<typeof songSchema>;
export type CategoryFile = z.infer<typeof categoryFileSchema>;
export type ManifestCategory = z.infer<typeof manifestCategorySchema>;
export type Manifest = z.infer<typeof manifestSchema>;

/**
 * Checks a downloaded category file against its manifest entry. The caller computes the
 * sha256 of the downloaded bytes, because hashing differs per platform.
 */
export function matchesManifest(
  entry: ManifestCategory,
  file: CategoryFile,
  actualSha256: string,
): boolean {
  return (
    actualSha256.toLowerCase() === entry.sha256 &&
    file.categoryId === entry.id &&
    file.version === entry.version &&
    file.songs.length === entry.songCount
  );
}

/** A song listed in several categories must be identical everywhere. Returns ids that are not. */
export function findConflictingSongIds(files: readonly CategoryFile[]): string[] {
  const seen = new Map<string, string>();
  const conflicts = new Set<string>();
  for (const song of files.flatMap((file) => file.songs)) {
    const fingerprint = JSON.stringify([
      song.title,
      song.artist,
      song.year,
      MUSIC_SERVICES.map((service) => song.links[service] ?? null),
      song.mbid ?? null,
    ]);
    const previous = seen.get(song.id);
    if (previous === undefined) seen.set(song.id, fingerprint);
    else if (previous !== fingerprint) conflicts.add(song.id);
  }
  return [...conflicts];
}

function hasDuplicates(values: readonly string[]): boolean {
  return new Set(values).size !== values.length;
}
