import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { MIGRATIONS_DIR } from './config';
import { all, migrate, openDb } from './db';

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe('migrations', () => {
  it('create the schema and the four launch categories', () => {
    const db = openDb(':memory:');
    const categories = all<{ id: string; version: number }>(
      db,
      'SELECT id, version FROM categories ORDER BY sort_order',
    );
    expect(categories).toEqual([
      { id: 'classics', version: 0 },
      { id: 'guilty', version: 0 },
      { id: 'animated', version: 0 },
      { id: 'eighties', version: 0 },
    ]);
  });

  it('run only once', () => {
    const db = openDb(':memory:');
    expect(migrate(db, MIGRATIONS_DIR)).toEqual([]);
    expect(all(db, 'SELECT * FROM categories')).toHaveLength(4);
  });

  it('keep the data when a database file is opened again', () => {
    const dir = mkdtempSync(join(tmpdir(), 'curator-'));
    dirs.push(dir);
    const path = join(dir, 'data', 'curator.db');
    const first = openDb(path);
    first.exec("UPDATE categories SET version = 5 WHERE id = 'guilty'");
    first.close();
    const again = openDb(path);
    expect(all(again, "SELECT version FROM categories WHERE id = 'guilty'")).toEqual([
      { version: 5 },
    ]);
    again.close();
  });

  it('enforce foreign keys', () => {
    const db = openDb(':memory:');
    expect(() =>
      db.exec(
        "INSERT INTO category_songs (category_id, song_id) VALUES ('classics', 's_missing0')",
      ),
    ).toThrow();
  });
});
