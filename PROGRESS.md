# Progress

_Last updated: 2026-12-29_

## Phases

| Phase | Status |
|---|---|
| 1 · APK analysis | ✅ Done ([APK_ANALYSIS.md](APK_ANALYSIS.md)) |
| 2 · Product discovery | ✅ Done |
| 3 · Product concept | ✅ Approved ([PRODUCT.md](PRODUCT.md)) |
| 4 · Visual direction | ✅ F · Disco Jukebox approved ([DESIGN_SYSTEM.md](DESIGN_SYSTEM.md), [design canvas](https://claude.ai/artifact/HrQTN3nX2PvJ6QqGjg6jXb)) |
| 5 · Architecture | ✅ Approved ([ARCHITECTURE.md](ARCHITECTURE.md)) |
| 6 · Planning documents | ✅ PLAN.md approved |
| 7 · Implementation | ⏳ M2 done; next M3 (songs, owner) and M4 (mobile foundation) |

## Milestones

| M | Name | Status | Notes |
|---|---|---|---|
| M0 | Repo, tooling, CI | ✅ | CI green on GitHub (confirmed by owner). Branch protection not set |
| M1 | Core engine | ✅ | T1.1–T1.5 done, merged to `main`, CI green (confirmed by owner) |
| M2 | Curator tool | ✅ | T2.1–T2.5 done, on `main`. Library live at `https://year-dial.b96karin.workers.dev` |
| M3 | Seed library content | ⏳ | Owner task. Target about 100 songs per category. 1 song so far (Guilty pleasures) |
| M4 | Mobile foundation | ⬜ | |
| M5 | Game flow | ⬜ | |
| M6 | Library sync and offline | ⬜ | |
| M7 | Polish | ⬜ | |
| M8 | Recap and share | ⬜ | Should have |
| M9 | Ads and consent | ⬜ | Should have |
| M10 | Purchases and packs | ⬜ | Should have |
| M11 | Release preparation | ⬜ | |

## Open decisions (owner)

| # | Decision | Needed by |
|---|---|---|
| O1 | Final app name and **permanent** Android package id | T11.1 (before the first Play upload) |
| O2 | Crash reporting: legitimate interest or behind consent | T11.3 |
| O3 | Whether to show service logos on play buttons (check each brand's rules) or keep icon + text | T11.2 |
| O4 | Pack themes and prices | T10.1 |

## Log

- 2026-12-29: Discovery completed. The Spotify Developer Policy bans games and quizzes, so the decision is no Spotify API and links only. Concept, design (F) and architecture approved. Planning documents written.
- 2026-12-29: T0.1 workspace scaffold done. `lint`, `typecheck`, `test`, `format:check` pass (no tests exist yet); `npm audit` reports 0 vulnerabilities (Vitest upgraded to 5). Model switched to Sonnet for routine work.
- Environment notes: Node 26 is installed, the plan and `.nvmrc` say 24 LTS. Java and Android tools are not installed (needed from M4). The project folder is inside OneDrive, which also syncs `node_modules`.
- 2026-12-29: T1.1 schemas done (49 tests). Links are only checked for `https:` until T1.2 adds the host allow-list to the schema.
- 2026-12-29: T1.2 link allow-list and fallback order done (93 tests in core). The song schema now enforces the allow-list.
- 2026-12-29: T1.3 scoring done (112 tests in core). `totals` takes the team list as well as the rounds, so teams without points still appear.
- 2026-12-29: T1.4 song selection done (124 tests in core). Signatures differ a little from PLAN.md: `buildPool(categories)` and `drawSongs(pool, history, count, rng)`, because the no-repeat rule needs the game length and the link fallback makes the preferred service irrelevant for the pool.
- 2026-12-29: T1.5 game state machine done (167 tests in core, 100 % lines, 97.6 % branches; `npm run coverage -w packages/core`). Beyond the plan: skipSong accepts `null` when no replacement is left, which shortens the game.
- 2026-12-29: T2.1 curator scaffold done. Fastify API on 127.0.0.1:5174, Vite UI on 127.0.0.1:5173, `node:sqlite` with a migrations runner; `001_init.sql` is exactly DATABASE.md §2 plus the 4 categories. The API refuses unknown `Host` headers and writes from other origins.
- 2026-12-29: T2.2 MusicBrainz client done. 1 request/s queue, up to 3 retries on 503 (1 s, 2 s, 4 s), 7-day `mb_cache`. Year = earliest dated Official release; `first-release-date` only as a fallback, flagged in the editor. The fixtures in `apps/curator/server/__fixtures__` are **hand-written** in the MusicBrainz JSON format with invented songs, not recorded, because recording needs your contact in the User-Agent. Search stays off until `MB_CONTACT_URL` is set in `apps/curator/.env`.
- 2026-12-29: T2.3 song editor done: song list with counts per category, MusicBrainz search, editor with evidence table, live link checks, "Year verified", categories and notes. Changing the year unticks "Year verified". Approval needs a verified year and at least one *allowed* link; the same rules run in the UI and the API (`apps/curator/shared/rules.ts`). Adding a song by hand also works.
- 2026-12-29: T2.4 publish done. Writes `library-site/v1/` (+ `_headers`) and `apps/mobile/assets/library/`; versions go up only when a category's songs change (compared with the last published file, so no schema change was needed); `libraryVersion` is `YYYY.MM.DD-n`. 220 tests in total (53 curator, 167 core). Checked in the browser: add by hand, approve, MusicBrainz flow (against fixtures) and publish (into a scratch folder). Not yet tried against the live MusicBrainz.
- 2026-12-29: T2.5 hosting live at `https://year-dial.b96karin.workers.dev`. The Cloudflare dashboard created Workers projects rather than Pages, so the owner approved decision D6: Cloudflare Workers static files, configured by the root `wrangler.jsonc` (assets only, no Worker script). Checked live: the start page answers 200, `X-Content-Type-Options: nosniff` applies everywhere, `/v1/manifest.json` gets `Cache-Control: public, max-age=300`, and `_headers` itself is not served. Still to check: the manifest and category files after the first publish.
- 2026-12-29: T2.5 done. First publish, library `2026.12.29-1` (Guilty pleasures v1, 1 song), pushed and deployed. Live check: `/v1/manifest.json` 200 `application/json` with `Cache-Control: public, max-age=300`; `/v1/categories/guilty.1.json` 200 with `public, max-age=31536000, immutable`; both files are byte-identical to the repository and the sha256 matches the manifest. M2 complete.
