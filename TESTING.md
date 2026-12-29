# Test strategy

## 1. Layers

| Layer | Tool | Where | Runs |
|---|---|---|---|
| Unit (pure logic) | Vitest | `packages/core/**/*.test.ts`, `apps/curator/**/*.test.ts` | Every commit (CI) |
| Component | Jest (`jest-expo` preset) + React Native Testing Library | `apps/mobile/**/*.test.tsx` | Every commit (CI) |
| End-to-end (Android) | Maestro flows | `apps/mobile/e2e/*.yaml` on an Android emulator with a `preview` build | Before each milestone is marked done, and before each release |
| Manual device checks | Checklist §4 | Physical Android phone + emulators | Each milestone touching UI |

**Coverage targets:** `packages/core` ≥ 90 % lines and branches, and the curator export and MusicBrainz parsing ≥ 80 %. UI coverage isn't a target, so use meaningful tests instead.

## 2. Required tests per area

### packages/core

- **Scoring:**
  - Diffs 0, 1, 2, 3, 5, 6 and −2 give 3, 2, 2, 1, 1, 0 and 2.
  - Quick mode with one or several closest teams.
  - Totals, and the winner with ties.
- **State machine:**
  - Every transition in ARCHITECTURE.md §3.3.
  - Illegal events are ignored (the state is unchanged).
  - A full 10-song game with 3 teams.
  - Skip song.
  - Pause and resume.
  - Serialize and deserialize round-trip.
- **Selection:**
  - A seeded RNG gives a deterministic order.
  - No repeats within a game.
  - History exclusion, and the reset when the pool is too small.
  - Mix everything spans categories without duplicates (the same song in 2 categories counts once).
  - Songs without a usable link are excluded.
- **Schemas:**
  - Valid fixtures pass. Each rule in DATABASE.md §1 has a failing fixture.
  - A sha256 mismatch is rejected.
- **Links:** allow-list accept and reject cases for each service (including `javascript:`, `intent:`, `http:` and look-alike hosts such as `open.spotify.com.evil.io`).

### apps/curator

- **MusicBrainz client:**
  - The rate limiter never exceeds 1 request/s (fake timers).
  - Retry on 503.
  - The User-Agent header is present.
  - Responses are parsed from **recorded fixtures**. Tests never call the live API.
- **Year suggestion:** earliest official release year; ignores non-official releases; handles missing dates.
- **Approval rules:** can't approve without a verified year and a valid link.
- **Publish:**
  - Deterministic output (same DB gives the same bytes).
  - The version bumps only on change.
  - The manifest sha256 values match the files.
  - The output passes the core schemas.
  - The seed copy matches the CDN output.

### apps/mobile

- **Components:**
  - Each component in DESIGN_SYSTEM.md §5 renders in the dark and light themes, has an accessible label and role, and meets the 44 px minimum touch target.
- **Screens:**
  - Setup: the defaults are prefilled, a team can be added, removed and renamed (2–8), and Play is disabled with fewer than 2 teams.
  - Game: the state machine wiring is correct, the title is **not rendered before reveal** (an explicit test), and an `AppState` return moves to guessing.
  - Results: the winner, tie wording and share button.
- **Library sync:**
  - A mocked fetch with ETag 304 changes nothing.
  - A changed category is replaced atomically.
  - A bad sha256 or schema keeps the old data.
  - Offline uses the seed library.
- **Ads gating:** no ad in the first game, none during a game, none with the `no_ads` entitlement, and frequency capped.

### E2E (Maestro)

1. **First launch, offline:** home → setup → a 5-song game played to the end with 2 teams (link opening stubbed via `__DEV__` test mode) → results.
2. **Resume:** kill the app mid-game, relaunch, and land on the same song and team.
3. **Skip song** replaces the song and keeps the index.
4. **Settings:** change the preferred service and the theme, and both persist after a restart.

## 3. Acceptance criteria for the MVP (release gate)

- [ ] All of PRODUCT.md §11's **Must have** items work on the device matrix.
- [ ] A new player can go from opening the app to the first song in **≤ 3 taps** (setup defaults).
- [ ] A full 10-song game with 4 teams completes with no crash, and the reveal never leaks the answer early.
- [ ] Playing offline works with the seed library. The online sync updates the library without an app release.
- [ ] Zero accessibility blockers in the TalkBack pass. All text contrast ≥ 4.5:1 (control borders ≥ 3:1).
- [ ] Cold start ≤ 2.5 s on a mid-range device. The reveal animation holds 60 fps or disables itself under Reduce Motion.
- [ ] CI is green, the core coverage target is met, and all Maestro flows pass.
- [ ] The privacy policy is live, the Data safety form is filled, and the IARC rating is done.

## 4. Device and screen matrix (manual)

| Profile | Example | Check |
|---|---|---|
| Small phone | 360 × 640 dp emulator, Android 10 (API 29) | Setup fits with scrolling, nothing clipped |
| Typical phone | Pixel 8 class, 412 × 915, Android 15/16 | Full flow, 60 fps reveal |
| Large phone / foldable | 480+ dp wide | Content max-width 480, centred |
| Tablet | 800 × 1280 | Usable, centred column (not optimized) |
| Font scale 200 % | Any | Text wraps, buttons grow, no overlap |
| TalkBack on | Physical device | Every control is announced, the reveal live-region message, focus order |
| Dark / light / Reduce Motion | Any | Correct tokens, no slide or scale animations |
| Airplane mode | Any | Offline banner, game playable until "Open song" |

`minSdkVersion` 24 (Android 7). Confirm it against the Expo SDK 58 default and use the higher of the two.

## 5. Definition of done (every task)

1. The acceptance criteria in PLAN.md are met.
2. The required tests are written and passing locally (`npm test` at the root).
3. `npm run lint` and `npm run typecheck` are clean.
4. There are no TODOs or placeholder UI in shipped code paths.
5. PROGRESS.md is updated.
