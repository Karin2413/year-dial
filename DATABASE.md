# Data model and access

There are three stores, each with a clear owner. **No server database exists.**

| Store | Where | Owner | Contains personal data? |
|---|---|---|---|
| Curator DB | `apps/curator/data/curator.db` (your PC) | You | No (music metadata only) |
| Published library | Cloudflare Workers static files, public | Generated | No |
| Device DB | `expo-sqlite` on each phone | The player | Team names (stay on the device) |

## 1. Published library format (JSON, schemas in `packages/core/schema.ts`)

### `/v1/manifest.json`

```json
{
  "schemaVersion": 1,
  "libraryVersion": "2027.01.15-1",
  "generatedAt": "2027-01-15T10:00:00Z",
  "categories": [
    {
      "id": "classics",
      "title": "All-time classics",
      "description": "The hits everyone knows, 1960s to now",
      "version": 3,
      "songCount": 104,
      "packId": null,
      "file": "categories/classics.3.json",
      "sha256": "…64 hex…"
    }
  ]
}
```

### `/v1/categories/<id>.<version>.json`

```json
{
  "categoryId": "classics",
  "version": 3,
  "songs": [
    {
      "id": "s_7f3c9a1e",
      "title": "Never Gonna Give You Up",
      "artist": "Rick Astley",
      "year": 1987,
      "links": {
        "spotify": "https://open.spotify.com/track/…",
        "youtubeMusic": "https://music.youtube.com/watch?v=…",
        "appleMusic": "https://music.apple.com/…",
        "youtube": "https://www.youtube.com/watch?v=…"
      },
      "mbid": "optional MusicBrainz recording id"
    }
  ]
}
```

### Validation rules (zod, enforced by the curator on publish and the app on download)

- `id`: `^s_[a-z0-9]{8}$`, stable forever, unique across all categories (a song in two categories has the same id).
- `year`: integer, 1900 ≤ year ≤ the current year.
- `links`: at least one key. Each URL must match its service's host allow-list (SECURITY.md §3).
- `title` and `artist`: 1–200 characters, trimmed.
- The category file's sha256 must equal the manifest entry, otherwise the file is rejected.

## 2. Curator DB (`node:sqlite`)

```sql
CREATE TABLE songs (
  id             TEXT PRIMARY KEY,                 -- s_xxxxxxxx
  title          TEXT NOT NULL,
  artist         TEXT NOT NULL,
  year           INTEGER,
  year_verified  INTEGER NOT NULL DEFAULT 0,       -- 0/1, set only by a human
  year_evidence  TEXT,                             -- JSON: releases considered
  mbid           TEXT UNIQUE,
  status         TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','approved','retired')),
  notes          TEXT,
  created_at     TEXT NOT NULL,
  updated_at     TEXT NOT NULL
);
CREATE TABLE song_links (
  song_id   TEXT NOT NULL REFERENCES songs(id) ON DELETE CASCADE,
  service   TEXT NOT NULL CHECK (service IN ('spotify','youtubeMusic','appleMusic','youtube')),
  url       TEXT NOT NULL,
  source    TEXT NOT NULL CHECK (source IN ('musicbrainz','manual')),
  last_checked_at TEXT,
  PRIMARY KEY (song_id, service)
);
CREATE TABLE categories (
  id          TEXT PRIMARY KEY,                    -- classics, guilty, animated, eighties (^[a-z][a-z0-9-]{1,30}$)
  title       TEXT NOT NULL,
  description TEXT NOT NULL,
  pack_id     TEXT,                                -- NULL = free
  version     INTEGER NOT NULL DEFAULT 0,
  sort_order  INTEGER NOT NULL
);
CREATE TABLE category_songs (
  category_id TEXT NOT NULL REFERENCES categories(id),
  song_id     TEXT NOT NULL REFERENCES songs(id),
  PRIMARY KEY (category_id, song_id)
);
CREATE TABLE publishes (
  id INTEGER PRIMARY KEY, library_version TEXT NOT NULL, published_at TEXT NOT NULL, summary TEXT NOT NULL
);
CREATE TABLE mb_cache (
  url TEXT PRIMARY KEY, body TEXT NOT NULL, fetched_at TEXT NOT NULL
);
```

**Rules:**
- **Approving a song** requires `year IS NOT NULL AND year_verified = 1` plus at least 1 link.
- **Publishing** exports only `approved` songs, and bumps a category's `version` only if its content changed.
- **Retired songs** stay in the DB, so ids are never reused.
- Migrations are numbered SQL files in `apps/curator/migrations/` and are applied on start.

## 3. Device DB (`expo-sqlite`)

```sql
CREATE TABLE library_categories (
  id TEXT PRIMARY KEY, title TEXT NOT NULL, description TEXT NOT NULL,
  version INTEGER NOT NULL, pack_id TEXT, sort_order INTEGER NOT NULL
);
CREATE TABLE library_songs (
  id TEXT PRIMARY KEY, title TEXT NOT NULL, artist TEXT NOT NULL, year INTEGER NOT NULL,
  links_json TEXT NOT NULL
);
CREATE TABLE library_category_songs (
  category_id TEXT NOT NULL, song_id TEXT NOT NULL, PRIMARY KEY (category_id, song_id)
);
CREATE TABLE play_history (
  song_id TEXT PRIMARY KEY, last_played_at TEXT NOT NULL, times_played INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);   -- manifest etag, libraryVersion, lastSyncAt
```

Key-value storage (`expo-sqlite/kv-store`, via a zustand persist adapter):

| Key | Content |
|---|---|
| `settings` | Preferred service, scoring mode, theme, haptics, reduce-motion override, ad consent status mirror |
| `lastSetup` | Team names and colours, category, length |
| `activeGame` | Serialized game state (resume after the app is killed). Cleared on finish. |
| `stats` | `gamesCompleted` (used for the "no ads in the first game" rule and the tutorial) |
| `entitlements` | Cache of RevenueCat entitlements (RevenueCat stays the source of truth) |

## 4. Access control

- **Curator DB:** a local file. The Fastify server listens only on `127.0.0.1`, and CORS is limited to its own origin.
- **Published library:** public read, write only through git push to the repository (GitHub account with 2FA).
- **Device DB:** app sandbox only. No export and no sync. Uninstalling deletes everything.
- **Secrets:** none ship in the app beyond public client keys (AdMob app id, RevenueCat public SDK key, Sentry DSN). See SECURITY.md.
