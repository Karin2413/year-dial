# Architecture

> Status: **Approved (2026-12-29)**. Product: [PRODUCT.md](PRODUCT.md) · Design: [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md) · Data: [DATABASE.md](DATABASE.md)
> Facts verified 2026-12-29: Expo SDK 58 (React Native 0.88) is the latest stable release. Google Play requires **targetSdk 36** for new apps and updates from 31 Aug 2026.

## 1. Overview

```
┌──────────── Your PC (never online as a server) ────────────┐
│  apps/curator  (local web app on 127.0.0.1)                │
│    MusicBrainz lookup → you verify year + paste links      │
│    SQLite curator.db (source of truth)                     │
│    "Publish" → writes library-site/ (static JSON)          │
└───────────────┬────────────────────────────────────────────┘
                │ git push (manual)
                ▼
     Cloudflare Workers static files (free hosting + CDN)
       /v1/manifest.json   /v1/categories/<id>.<ver>.json
                │ HTTPS GET (anonymous, cached)
                ▼
┌──────────── apps/mobile (Expo / React Native) ─────────────┐
│  bundled seed library → SQLite cache → game engine         │
│  opens songs via plain links (Spotify / YT Music / Apple)  │
│  AdMob + UMP consent · RevenueCat · Sentry                 │
└────────────────────────────────────────────────────────────┘
```

There is **no application server and no user accounts.** Players only download public static files.

## 2. Repository layout (npm workspaces, TypeScript everywhere)

```
/apps/mobile        Expo SDK 58 app (Expo Router, dev build, not Expo Go)
/apps/curator       local curation tool: Vite + React UI, Fastify API, node:sqlite
/packages/core      pure TS: types, zod schemas, scoring, song selection, game state machine
/library-site       generated static output (committed, deployed by Cloudflare Workers)
/docs/legal         privacy policy and terms (published as pages on library-site)
```

- Node **24 LTS**, npm workspaces, TypeScript `strict`, ESLint + Prettier.
- `packages/core` has **no React or React Native imports**, so it is testable with Vitest in plain Node.

## 3. Mobile app

### 3.1 Libraries

| Concern | Library |
|---|---|
| Navigation | `expo-router` (file-based) |
| State (game session, settings) | `zustand` + persistence to `expo-sqlite/kv-store` |
| Local DB (library cache, play history) | `expo-sqlite` |
| Animations | `react-native-reanimated` (+ `useReducedMotion`) |
| Fonts | `expo-font`, with Righteous and DM Sans **bundled** |
| Opening links | `expo-linking` (`Linking.openURL`) and `AppState` to detect return |
| i18n | `i18next` + `react-i18next`. **All strings in `locales/en.json`** |
| Ads | `react-native-google-mobile-ads` (includes the UMP consent API) |
| Purchases | `react-native-purchases` (RevenueCat) |
| Crash reporting | `@sentry/react-native` (no PII, no session replay) |
| Share recap | `react-native-view-shot` + `expo-sharing` |
| Haptics | `expo-haptics` |

Add a library only if this table lacks one for the job. Record any new dependency in this file.

### 3.2 Screens (Expo Router)

| Route | Purpose |
|---|---|
| `/` | Home: arch hero, **Start game**, links to Packs, How to play, Settings |
| `/setup` | Teams (2 prefilled, up to 8), category (Mix everything is the default), length 5/10/20, Play. The last setup is remembered. |
| `/game` | **One screen** driven by the game state machine (§3.3) |
| `/results` | Final scoreboard, recap card, Share, Play again, Home |
| `/settings` | Preferred music service, scoring mode (precise/quick), theme, haptics, reduce motion, privacy choices, restore purchases, about/licences |
| `/packs` | Category packs and purchases (Should have) |
| `/how-to-play` | Static rules (the tutorial also runs inside the first game) |

### 3.3 Game state machine (`packages/core/game.ts`)

```
setup ──start──▶ ready(song i)
ready ──openSong──▶ listening        (link opened, app goes to background)
listening ──appReturned / tapGuess──▶ guessing(team t)
guessing(t) ──submit──▶ guessing(t+1) … ──last team──▶ reveal
   (quick mode skips guessing: listening ──reveal──▶ reveal ──pickClosest──▶ scored)
reveal ──next──▶ ready(song i+1)  |  ──last song──▶ finished
any ──skipSong (broken link)──▶ ready(replacement song, same index)
any ──pause──▶ paused ──resume──▶ previous
```

- Pure reducer: `(state, event) => state`. It is persisted after every event, so a killed app **resumes the game**.
- **Scoring** (`scoring.ts`), precise mode, using |guess − year|: 0 → **3**, ≤2 → **2**, ≤5 → **1**, else **0**. Ties all score. Quick mode: the host taps one or more closest teams, which get **1** point each.
- **Winner:** the highest total. A tie gives a shared win.

### 3.4 Song selection (`selection.ts`)

- The pool is the chosen category (or all categories for **Mix everything**), minus songs with no usable link for the preferred service and no fallback.
- **No repeats:** exclude songs in `play_history` until fewer than `length × 2` candidates remain, then forget the oldest history entries in that pool.
- Randomness comes from an injectable RNG (seeded in tests).

### 3.5 Opening songs

1. Use the preferred service's link if the song has one. Otherwise fall back to the other services in the order Spotify → YouTube Music → Apple Music → YouTube.
2. **Validate the URL** against the allowed hosts before opening (see SECURITY.md).
3. On `AppState` → `active` while in `listening`, show the big "Enter guesses" state. There's also a manual "I'm back" button.
4. Show "Open in {Service}" buttons with the correct brand wording. See [SPOTIFY_INTEGRATION.md](SPOTIFY_INTEGRATION.md).

### 3.6 Library sync and offline

- **First launch:** load the bundled seed library from `assets/library/` (the same format as the CDN), so the app works with no network.
- **On app start** (at most every 6 h) and on pull-to-refresh in Packs: `GET /v1/manifest.json` with `If-None-Match` (ETag).
  - For each category whose `version` changed: download the file, check its sha256 against the manifest, validate it with zod, and replace the rows in a single SQLite transaction.
  - Any failure keeps the old data and logs to Sentry (no user-facing error unless the library is empty).
- **Offline:** everything works except actually playing a song. The play card shows an offline banner, and the "Open song" button explains that internet is needed.

### 3.7 Ads (Should have, milestone M9)

- Request consent with UMP before initializing ads. **Non-personalized ads only** (`requestNonPersonalizedAdsOnly: true`).
- **Interstitial only** when leaving `/results`: never during a game, never in the user's first completed game, at most 1 per 10 minutes.
- No ads at all once any purchase has been made (the `no_ads` entitlement).

### 3.8 Purchases (Should have, milestone M10)

- RevenueCat with anonymous app user IDs. No account is needed, and Restore uses the store receipt.
- Products: one non-consumable per pack plus `unlock_all`. **Every** product grants the entitlement `no_ads` plus its pack entitlement.
- Verified pricing: RevenueCat is free under $2.5k monthly tracked revenue, then 1 %.
- The pack-to-category mapping comes from the manifest (`packId`). Locked categories are visible with a "Get pack" button.

### 3.9 Theming and accessibility

- `theme.ts` exports the dark and light tokens from DESIGN_SYSTEM.md. Components read only tokens, never raw hex values.
- Theme follows `useColorScheme()` with a manual override. `allowFontScaling` stays enabled. Layouts must survive a 200 % font scale.

## 4. Curator tool (`apps/curator`)

- **Local only:** the Fastify server binds to `127.0.0.1:5174`. There's no login, because it's never deployed.
- **Storage:** `apps/curator/data/curator.db` via Node's built-in `node:sqlite`, so there's no native compile on Windows. Back it up by committing it to the private repository.
- **Dependencies** (curator only, never shipped in the app): `fastify`, `react`, `react-dom`, `zod`, `@year-dial/core`; for development `vite`, `@vitejs/plugin-react`, `tsx` and type packages. The API also refuses requests whose `Host` is not `127.0.0.1`/`localhost` (DNS rebinding) and writes from other origins.

### MusicBrainz client

- At most **1 request per second** (a queued limiter). Retry on 503 with exponential backoff and a maximum of 3 retries.
- User-Agent: `YearDialCurator/<version> ( <CONTACT_URL from .env> )`. The contact detail lives only in the local `.env`.
- **Search:** `/ws/2/recording?query=…&fmt=json`.
- **Detail:** `/ws/2/recording/<mbid>?inc=releases+url-rels+artist-credits&fmt=json`.
- **Release year suggestion:** the earliest `date` year across the recording's releases with `status=Official` (the field `first-release-date` is used only if present, because it's unconfirmed).
- All MusicBrainz data used is **core data (CC0)**: titles, artist credits, release dates and URL relationships.

### Curator workflow

1. Search, pick a recording, then see the suggested year with its evidence (release list) and any streaming links found in `url-rels`.
2. Paste or confirm links. Each one is validated against the URL patterns.
3. Tick **"Year verified"**. A song can only be approved once that's ticked and it has ≥ 1 valid link.
4. Assign it to one or more categories.
5. **Publish:**
   - Export the approved songs per category to `library-site/v1/categories/<id>.<version>.json`.
   - Write `manifest.json` with the sha256 of each file.
   - Validate everything with the `packages/core` zod schemas, then show a diff summary.
   - Copy the same output into `apps/mobile/assets/library/` (the seed library).
   - Categories without approved songs are left out of the manifest. Old category versions stay in `library-site` (apps with an older manifest may still fetch them); the seed keeps only the current ones.
   - You commit and push yourself.

## 5. Hosting and delivery

- **Cloudflare Workers static files** deploy `/library-site` from GitHub on push (Workers Builds runs `npx wrangler deploy` with the root `wrangler.jsonc`; there is no Worker script). The free tier is enough. Address: `https://year-dial.b96karin.workers.dev`. Headers come from `library-site/_headers`:
  - `manifest.json`: `Cache-Control: public, max-age=300`.
  - Category files have versioned names: `Cache-Control: public, max-age=31536000, immutable`.
- The privacy policy page is also served there (the Play Store needs a public URL).

## 6. Rate limits and resilience

| Dependency | Limit | Handling |
|---|---|---|
| MusicBrainz | 1 request/s | Queue, backoff on 503, cache responses in `mb_cache` |
| Cloudflare Workers static files | Generous, static (requests for static files are free) | ETag, sync at most every 6 h per device, immutable files |
| Music links | — | Skip-song action, link host allow-list, periodic link check in the curator (Could have) |
| AdMob / RevenueCat | SDK-managed | Failures never block the game. Ads are simply skipped. |

## 7. Builds and deployment

- EAS Build profiles:
  - `development`: dev client, for local testing.
  - `preview`: internal APK for test nights.
  - `production`: AAB for the Play Store.
- `app.config.ts`: `android.package` is **TBD, decided before the first Play upload (it is permanent)**. Placeholder `app.yeardial.dev` for development.
- `targetSdkVersion` 36, set via `expo-build-properties` if the SDK default is lower.
- Play Console: internal testing → closed testing (a new personal developer account needs a closed test with testers before production; check the current rule when you get there) → production.

## 8. Monitoring

- Sentry: crashes and handled errors (library sync, link open failures). **No PII**, and team names are never sent. Before release, decide whether to put this behind consent (see SECURITY.md).
- Success metrics (PRODUCT.md §12) come from Play Console vitals and ratings, plus RevenueCat. **No analytics SDK in the MVP.**

## 9. Key decisions log

| # | Decision | Reason |
|---|---|---|
| D1 | No Spotify Web API or SDK anywhere (app **and** curator) | The Spotify Developer Policy prohibits games and trivia quizzes |
| D2 | Static JSON library, no runtime backend | Lowest cost, works offline, no inactivity pausing |
| D3 | Expo / React Native over Flutter | iOS builds from Windows through EAS, one language with the curator |
| D4 | Local-only curator | No auth or hosting to secure, and the solo curator is on one PC |
| D5 | All 4 launch categories free, paid packs are **new** categories | A generous first impression, and packs add value instead of locking the basics |
| D6 | Host the library on Cloudflare Workers static files instead of Cloudflare Pages (owner approved, 2026-12-29) | Cloudflare's dashboard now creates Workers projects; the same `_headers` rules apply and no Worker code runs |
