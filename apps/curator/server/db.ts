import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { MIGRATIONS_DIR } from './config';

export type Db = DatabaseSync;

/** Opens (or creates) the database and applies any new migrations. */
export function openDb(path: string, migrationsDir = MIGRATIONS_DIR): Db {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec('PRAGMA foreign_keys = ON');
  migrate(db, migrationsDir);
  return db;
}

/** Applies migrations named like `001_name.sql` that have not run yet. Returns their numbers. */
export function migrate(db: Db, migrationsDir: string): number[] {
  db.exec(
    'CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL)',
  );
  const applied = new Set(
    all<{ version: number }>(db, 'SELECT version FROM schema_migrations').map((r) => r.version),
  );
  const pending = readdirSync(migrationsDir)
    .filter((file) => /^\d{3}_[a-z0-9_]+\.sql$/.test(file))
    .sort()
    .map((file) => ({ file, version: Number(file.slice(0, 3)) }))
    .filter(({ version }) => !applied.has(version));

  for (const { file, version } of pending) {
    transaction(db, () => {
      db.exec(readFileSync(join(migrationsDir, file), 'utf8'));
      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(
        version,
        new Date().toISOString(),
      );
    });
  }
  return pending.map(({ version }) => version);
}

export function transaction<T>(db: Db, work: () => T): T {
  db.exec('BEGIN');
  try {
    const result = work();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

type Params = Record<string, string | number | null>;

/** Typed query helpers. Column names in SQL must match the row type. */
export function all<T>(db: Db, sql: string, params: Params = {}): T[] {
  return db.prepare(sql).all(params) as unknown as T[];
}

export function get<T>(db: Db, sql: string, params: Params = {}): T | undefined {
  return db.prepare(sql).get(params) as unknown as T | undefined;
}

export function run(db: Db, sql: string, params: Params = {}): void {
  db.prepare(sql).run(params);
}
