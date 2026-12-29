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
| 7 · Implementation | ⏳ M1 done, merge pending |

## Milestones

| M | Name | Status | Notes |
|---|---|---|---|
| M0 | Repo, tooling, CI | ✅ | CI green on GitHub (confirmed by owner). Branch protection not set |
| M1 | Core engine | ✅ | T1.1–T1.5 done on branch `m1-core-engine`. Not yet merged to `main`, so CI has not run on it |
| M2 | Curator tool | ⬜ | |
| M3 | Seed library content | ⬜ | Owner task. Target about 100 songs per category |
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
