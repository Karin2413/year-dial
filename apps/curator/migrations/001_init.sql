-- Curator database, version 1. Exactly the schema in DATABASE.md §2.

CREATE TABLE songs (
  id             TEXT PRIMARY KEY,
  title          TEXT NOT NULL,
  artist         TEXT NOT NULL,
  year           INTEGER,
  year_verified  INTEGER NOT NULL DEFAULT 0,
  year_evidence  TEXT,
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
  id          TEXT PRIMARY KEY,
  title       TEXT NOT NULL,
  description TEXT NOT NULL,
  pack_id     TEXT,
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

INSERT INTO categories (id, title, description, sort_order) VALUES
  ('classics', 'All-time classics', 'The hits everyone knows, 1960s to now', 1),
  ('guilty', 'Guilty pleasures', 'Cheesy hits you secretly love', 2),
  ('animated', 'Animated movie songs', 'Songs from animated films', 3),
  ('eighties', 'The 80s', 'Hits from 1980 to 1989', 4);
