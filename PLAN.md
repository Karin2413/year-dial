# Implementation plan

> Read first: CLAUDE.md → PRODUCT.md → ARCHITECTURE.md → DESIGN_SYSTEM.md → DATABASE.md.
> Each task is small and independently testable. **Do not start a task until its dependencies are done.**
> Owner: **AI** = coding model · **YOU** = the project owner (accounts, content, decisions).
> Tests listed are the minimum. TESTING.md §2 has details.

## Milestone overview

| M | Name | Priority | Depends on |
|---|---|---|---|
| M0 | Repo, tooling, CI | Must | — |
| M1 | Core engine (`packages/core`) | Must | M0 |
| M2 | Curator tool | Must | M1 |
| M3 | Seed library content (~500 songs) | Must | M2 (runs in parallel with M4–M7) |
| M4 | Mobile foundation (theme, components, navigation) | Must | M1 |
| M5 | Game flow | Must | M4 |
| M6 | Library sync and offline | Must | M4, M2 (publish format) |
| M7 | Polish: reveal motion, accessibility, states, tutorial | Must | M5, M6 |
| M8 | Recap and share | Should | M5 |
| M9 | Ads and consent | Should | M7 |
| M10 | Purchases and packs | Should | M7 |
| M11 | Release preparation | Must | M7 (+ M8–M10 if included) |

---

## M0 · Repo, tooling, CI

**T0.1 Workspace scaffold** (AI)
- Root `package.json` with npm workspaces (`apps/*`, `packages/*`), Node 24 (`.nvmrc`), TS 5 strict base config, ESLint + Prettier, `.editorconfig`, `.gitignore` (node_modules, .env, *.db-journal, keystores, .expo).
- Root scripts: `lint`, `typecheck`, `test`, `format`.
- *Accept:* `npm install && npm run lint && npm run typecheck` pass on Windows.
- *Tests:* none (tooling).

**T0.2 Git and GitHub** (YOU + AI)
- `git init`, a private GitHub repository, branch protection on `main`, 2FA enabled.
- *Accept:* first commit pushed.

**T0.3 CI** (AI, needs T0.1, T0.2)
- GitHub Actions on push and PR: install, lint, typecheck, test, `npm audit --audit-level=high`, gitleaks.
- *Accept:* green run on `main`.

## M1 · Core engine (`packages/core`)

**T1.1 Types and schemas**
- `schema.ts`: zod schemas for the manifest, category file and song (DATABASE.md §1), plus exported TS types.
- *Tests:* valid and invalid fixtures for every rule.

**T1.2 Link allow-list** (needs T1.1)
- `links.ts`: `isAllowedLink(service, url)`, `pickLink(song, preferred)` with the fallback order.
- *Tests:* the accept/reject table in SECURITY.md §3, and the fallback order.

**T1.3 Scoring** (needs T1.1)
- `scoring.ts`: `scoreGuess(year, guess)`, `scoreQuick(teamIds)`, `totals(rounds)`, `winners(totals)`.
- *Tests:* TESTING.md §2 scoring cases.

**T1.4 Song selection** (needs T1.2)
- `selection.ts`: `buildPool(categories, songs, history, preferredService)`, `drawSongs(pool, n, rng)`, `seededRng(seed)`.
- *Tests:* deterministic, no repeats, history reset, Mix-everything de-duplication.

**T1.5 Game state machine** (needs T1.3, T1.4)
- `game.ts`: state types, `createGame(setup, songs)`, `reduce(state, event)`, `serialize` / `deserialize`.
- Covers every transition in ARCHITECTURE.md §3.3, including quick mode, skip and pause.
- *Tests:* every transition, illegal events, a full game, round-trip. Coverage ≥ 90 %.

## M2 · Curator tool (`apps/curator`)

**T2.1 Scaffold and DB** (needs T1.1)
- Vite + React UI and a Fastify API on `127.0.0.1:5174`.
- `node:sqlite`, a migrations runner, the schema in DATABASE.md §2, seeded with the 4 categories:
  - `classics` "All-time classics"
  - `guilty` "Guilty pleasures"
  - `animated` "Animated movie songs"
  - `eighties` "The 80s"
- `.env.example` with `MB_CONTACT_URL=`.
- *Accept:* `npm run dev -w apps/curator` opens the UI, and the DB is created.
- *Tests:* migrations apply to an empty DB and are idempotent.

**T2.2 MusicBrainz client** (needs T2.1)
- A rate limiter (1 request/s), backoff on 503, the User-Agent from the env, and an `mb_cache` table.
- `searchRecordings(q)` and `getRecording(mbid)` (`inc=releases+url-rels+artist-credits`).
- `suggestYear(recording)` and `extractLinks(recording)` (only allow-listed URLs).
- *Tests:* recorded JSON fixtures in `__fixtures__`, fake-timer limiter test. **No live calls in tests.**

**T2.3 Song editor UI** (needs T2.2)
- Screens: Search → Detail.
  - Detail shows the suggested year with a release-evidence table, the links found, paste inputs per service (validated live) and a "Year verified" checkbox.
  - Category assignment, notes, Save draft and Approve (disabled until the rules pass).
- Song list: filter by category and status, counts per category (target 100).
- *Accept:* you can add and approve a song end-to-end in under 60 s.
- *Tests:* approval rule unit tests, and an API route test with an in-memory DB.

**T2.4 Publish** (needs T2.3, T1.1)
- The export described in ARCHITECTURE.md §4. Writes `library-site/v1/…` and `apps/mobile/assets/library/…`, plus `_headers`, then shows a diff summary.
- *Tests:* deterministic output, version bump only on change, sha256 matches, schema-valid.

**T2.5 Hosting** (YOU + AI, needs T2.4)
- Connect a Cloudflare Workers project to the repository; the root `wrangler.jsonc` publishes `library-site` as static files (decision D6, replacing Pages).
- *Accept:* `https://year-dial.b96karin.workers.dev/v1/manifest.json` returns JSON with the right cache headers.

## M3 · Seed library content (YOU, runs in parallel)

**T3.1** Curate ≥ 25 songs per category (the minimum for internal testing). **T3.2** Reach about 100 songs per category before release.

**Content rules:**
- Year = the **original release year** of that recording (not a remaster or compilation).
- At least a Spotify **and** a YouTube link where possible.
- No duplicates across categories unless intended.

## M4 · Mobile foundation (`apps/mobile`)

**T4.1 Expo app scaffold** (needs T0.1)
- Expo SDK 58, TypeScript, expo-router, a dev client, EAS config with three profiles.
- `app.config.ts` with the placeholder package `app.yeardial.dev`, targetSdk 36, portrait only, dark splash in `bg` colour.
- *Accept:* a dev build runs on an Android emulator.

**T4.2 Theme and fonts** (needs T4.1)
- `theme.ts` with the dark and light tokens (DESIGN_SYSTEM.md §2), bundled Righteous and DM Sans, a ThemeProvider with system and override modes.
- *Tests:* a token-completeness test (both themes define every key).

**T4.3 i18n** (needs T4.1)
- i18next with `locales/en.json`. A lint rule or test fails on hard-coded user-facing strings in `app/` and `components/` (simple regex test acceptable).

**T4.4 Component library** (needs T4.2, T4.3)
- Every component in DESIGN_SYSTEM.md §5 **except** YearReveal (M7): PrimaryButton, SecondaryButton, IconButton, TeamChip, CategoryCard, SegmentedPills, ArchHero, YearPicker, ScoreRow, SongPlayCard, plus the Loading, Empty, Offline and Error states.
- *Tests:* render in both themes, accessible role and label, minimum 44 px hit area.

**T4.5 Navigation shell and persistence** (needs T4.4)
- All routes in ARCHITECTURE.md §3.2 as real screens (Home, How to play and Settings complete; others wired in M5–M10).
- zustand stores persisted to the kv-store.
- Settings: preferred service, scoring mode, theme, haptics, reduce-motion override. All persist.
- *Tests:* settings persist across a store re-create.

## M5 · Game flow (needs M1, M4)

**T5.1 Device library DB and seed import**
- `expo-sqlite` schema (DATABASE.md §3). On first launch, import the bundled seed library in one transaction.
- *Tests:* import is idempotent, and an invalid seed fails loudly in dev.

**T5.2 Setup screen**
- Teams 2–8 (add, rename, remove, colour and number badge), category grid (Mix everything spans 2 columns, locked categories shown later in M10), length 5/10/20, and Play.
- The last setup is prefilled.
- *Tests:* TESTING.md §2 setup cases.

**T5.3 Game screen: ready and listening**
- SongPlayCard ("Song 3 of 10", **no title**), the "Play on {Service}" button opens `pickLink`, an `AppState` return moves to guessing, a manual "I'm back" button, Skip song, Pause.
- *Tests:* no title rendered before reveal; AppState transitions.

**T5.4 Game screen: guessing**
- YearPicker for each team in turn (team colour, name, number), ±1 and ±10 buttons, Confirm.
- Quick mode skips this step.
- *Tests:* the guess order follows the team order, and quick mode skips.

**T5.5 Game screen: reveal and scoring (static version)**
- The year, title, artist and ScoreRows with points. In quick mode, a "Who was closest?" multi-select.
- Next song. The play history is written on reveal.
- *Tests:* scores displayed match core scoring; history recorded.

**T5.6 Results screen**
- The final scoreboard, winner and tie text, Play again (same setup), Home. `stats.gamesCompleted++`.
- **Resume:** an active game is restored on launch, with a "Continue game?" prompt on Home.
- *Tests:* resume after the store is re-created mid-game.

**T5.7 E2E flows 1–3** (Maestro, TESTING.md §2)

## M6 · Library sync and offline (needs M4, T2.4)

**T6.1 Sync service:** ETag manifest fetch, per-category download, sha256 check, zod validation, atomic replace, a 6-hour throttle, and Sentry logging.
- *Tests:* TESTING.md §2 library sync cases.

**T6.2 Offline UX:** NetInfo-based offline banner. "Play on …" explains that internet is needed. Everything else works.
- *Tests:* the banner shows when offline (mocked NetInfo).

## M7 · Polish (needs M5, M6)

**T7.1 YearReveal component:** the arch window, 3 neon tubes lighting in sequence, the year scale and glow (Reanimated), a haptic tick, and the reduced-motion variant. Replaces the static reveal.
- *Accept:* 60 fps on a mid-range device.
- *Tests:* the reduced-motion path renders the final state immediately.

**T7.2 Transitions and micro-interactions** per DESIGN_SYSTEM.md §6.

**T7.3 First-game tutorial:** 3 coach marks inside the first game (hide the phone → play → enter guesses), shown only while `gamesCompleted == 0`, with a Skip option.

**T7.4 Accessibility pass:** TalkBack labels and order, the reveal live-region announcement, a 200 % font-scale audit, and a contrast check against the tokens. Fix everything found.

**T7.5 Device matrix pass:** TESTING.md §4. Record the results in PROGRESS.md.

## M8 · Recap and share (Should, needs M5)

**T8.1** Results recap card: "Spot on: Lisa, 1987", "Furthest off: Sam, 6 years", the winner. Render it off-screen and share it as a PNG (`view-shot` + `expo-sharing`). No personal data leaves the device unless the user shares it.

## M9 · Ads and consent (Should, needs M7)

**T9.1 (YOU)** Create an AdMob account and app, and get the app id and interstitial unit id. Configure the GDPR message in AdMob's Privacy & messaging.

**T9.2** UMP consent on start, a "Privacy choices" entry in Settings, and non-personalized interstitials gated per ARCHITECTURE.md §3.7, using test ad unit ids in dev.
- *Tests:* gating rules (TESTING.md §2).

## M10 · Purchases and packs (Should, needs M7)

**T10.1 (YOU)** Play Console in-app products, plus a RevenueCat project with entitlements `no_ads`, `pack_<id>` and `unlock_all`.

**T10.2** RevenueCat SDK, the Packs screen, locked category cards, purchase and restore flows, and the entitlement cache.
- *Tests:* entitlement mapping and locked-category filtering in selection.

## M11 · Release preparation

**T11.1 (YOU)** Decide the **final name** and the **permanent package id** (check the store and trademarks), then update `app.config.ts`.

**T11.2** App icon and store graphics in the Disco Jukebox style (original artwork), plus screenshots from a `preview` build.

**T11.3** Privacy policy page, the Data safety form answers drafted from SECURITY.md §4, and the IARC questionnaire.

**T11.4 (YOU)** Play Console developer account ($25), internal testing track, then a closed test with testers (follow Play's current requirements for new personal accounts), then production.

**T11.5** Release gate: every checkbox in TESTING.md §3.
