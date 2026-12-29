# CLAUDE.md: Year Dial (working title)

A party game for one phone in which groups guess the **release year** of songs. Android first, built with Expo / React Native.

## Read before working

| File | Use |
|---|---|
| PRODUCT.md | What we build and why. **The scope is approved: don't add features.** |
| PLAN.md | The task list. Pick the next task whose dependencies are done. |
| PROGRESS.md | Current status. Update it after every task. |
| ARCHITECTURE.md | Stack, structure, state machine, decisions log |
| DESIGN_SYSTEM.md | Tokens, components, motion, accessibility |
| DATABASE.md | JSON formats and SQLite schemas |
| SPOTIFY_INTEGRATION.md | **Why no Spotify API is used.** Read it before touching music links. |
| SECURITY.md | Threats, link allow-list, privacy |
| TESTING.md | Required tests, device matrix, definition of done |
| APK_ANALYSIS.md | Reference app findings (functional reference only) |

## Hard rules

1. **Never** use the Spotify Web API, Web Playback SDK or any Spotify SDK or OAuth, not even in the curator. Songs open via plain links only.
2. **Never** copy code, artwork, branding or copy from the reference APK, or Spotify's visual design.
3. **Never** show the song title, artist or artwork before the reveal.
4. Open only URLs that pass `isAllowedLink` from `packages/core/links.ts`.
5. No accounts, no analytics SDKs, no new permissions, no new runtime dependencies without updating ARCHITECTURE.md (and SECURITY.md for permissions).
6. Never commit secrets (`.env`, keystores, service-account JSON). The MusicBrainz contact goes in the curator `.env` only.
7. Tests never call live external APIs. Use recorded fixtures.
8. Don't change approved decisions (ARCHITECTURE.md §9) or the scope. If a task seems to need it, stop and ask the owner.

## Conventions

- **Language:** TypeScript `strict`. No `any` (use `unknown` and narrow). Named exports. Functional React components.
- **Logic** lives in `packages/core` as pure functions. Screens and components contain no business rules.
- **Styling:** read colours, spacing and radii from `theme.ts` tokens, never hex literals in components. Text comes from `locales/en.json`, never hard-coded.
- **Accessibility:**
  - every touchable has `accessibilityRole` and `accessibilityLabel`;
  - minimum 44 × 44;
  - colour is never the only cue;
  - respect Reduce Motion.
- **Files:** `kebab-case.ts`, components `PascalCase.tsx`, tests next to the code as `*.test.ts(x)`.
- **Commits:** small, one task per commit, message `T5.3: game ready/listening state`. Branch per milestone (`m5-game-flow`) and merge to `main` when the milestone is green.

## Commands

Run all of these from the repository root.

```powershell
npm install
```

```powershell
npm run lint
```

```powershell
npm run typecheck
```

```powershell
npm test
```

```powershell
npm run dev -w apps/curator
```

```powershell
npm run start -w apps/mobile
```

Android builds need Android Studio with an emulator (API 36 image) or a physical phone with USB debugging. Cloud builds: `npx eas build --profile preview --platform android` from `apps/mobile`.

## Working method

1. Take the next task from PLAN.md, and read its acceptance criteria and required tests.
2. Implement it completely, with no placeholders or TODOs in shipped paths.
3. Write and run the tests, then lint and typecheck. Fix everything before moving on.
4. Update PROGRESS.md: task status, notes and anything learned.
5. **Escalate to the owner** (and to a high-reasoning model) for: security questions, a policy or legal question about music services, ads or privacy, schema changes, new dependencies, or any conflict between documents.

## Environment

- Windows 11 with PowerShell. Node 24 LTS. Use forward slashes in code paths.
- The owner is a single developer: prefer simple, well-documented solutions over clever ones.
