import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const CURATOR_VERSION = '0.1.0';
export const API_PORT = 5174;
export const UI_PORT = 5173;

export const CURATOR_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const REPO_ROOT = resolve(CURATOR_DIR, '../..');
export const MIGRATIONS_DIR = resolve(CURATOR_DIR, 'migrations');

export interface Config {
  dbPath: string;
  /** For the MusicBrainz User-Agent. Without it, MusicBrainz lookups are switched off. */
  contactUrl: string | null;
  targets: { site: string; seed: string };
}

export function loadConfig(): Config {
  const envFile = resolve(CURATOR_DIR, '.env');
  if (existsSync(envFile)) process.loadEnvFile(envFile);
  return {
    dbPath: resolve(CURATOR_DIR, 'data/curator.db'),
    contactUrl: process.env.MB_CONTACT_URL?.trim() || null,
    targets: {
      site: resolve(REPO_ROOT, 'library-site'),
      seed: resolve(REPO_ROOT, 'apps/mobile/assets/library'),
    },
  };
}
