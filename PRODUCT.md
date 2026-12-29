# Product Concept

> Status: **Approved v1 (2026-12-29)**. Changes to scope need explicit approval.
> Working title: **"Year Dial"** (placeholder; the final name is chosen in the design phase after a store and trademark check).

## 1. Purpose

A party game for one phone in which groups **guess the release year of songs**. The phone acts as game master: it hides the answer, collects each team's guess, reveals the year dramatically and keeps score.

## 2. Target audience

- Teens and adults (**13+**) at parties, family evenings, holidays and road trips.
- From 1 against 1 up to a large group: **2–8 players or teams**. A "team" can be one person.
- Marketed as a party game for friends and families, **not directed at children**.
- **English first**, **Android first**.

## 3. Unique selling proposition

"The music quiz where everyone can win." Guessing the year is fair across generations, scoring is objective, and the reveal is a moment, unlike name-that-tune games where the loudest music nerd wins. It's built on a **curated, verified library**, with no wrong years, no repeats and no setup hassle.

## 4. Core experience

1. **Home** → "Start game" (tap 1).
2. **Quick setup** → teams (2 pre-filled), category ("Mix everything" pre-selected), length (10 songs) → "Play" (tap 2–3). The last setup is remembered.
3. **Round loop:**
   1. A neutral "Song 3 of 10" screen and "▶ Open song". The host plays the song in their music app with the screen hidden.
   2. On return, a large "Enter guesses" screen: each team picks a year in turn (precise scoring).
   3. **Reveal:** a dial or radio-scale animation lands on the correct year, then points are awarded.
4. **End of game:** final scoreboard plus a **shareable recap** ("Spot on: Lisa, 1987").
5. **First game only:** a 3-step tutorial built into round 1 instead of a separate instructions page.

### Scoring

- **Precise (default, on):** every team enters a year. Exact = 3 points, within 2 years = 2, within 5 years = 1 (values to be tuned).
- **Quick (setting, off by default):** the host taps the closest team after the reveal, which earns 1 point.

## 5. Main use cases

- A group at a party plays a 10-song game in about 15 minutes.
- A family plays the "Animated movie songs" category on a holiday evening.
- A returning group starts a new game in 2 taps with their remembered teams.
- A player buys a themed pack, and ads disappear.

## 6. Inherited conceptually from the reference APK

- Themed music categories, renamed originals (no "Top 2000"/"Disney" trademarks).
- Song playback through external links to a music service.
- A curated song database.
- Simple, social, minimal-permission app.

## 7. Improved or removed

| Reference | New app |
|---|---|
| Free-form guessing, no structure | Teams, guess entry, reveal, scoring |
| Answer spoiled by the music app | A neutral hiding screen, an "Open song" step and a deliberate reveal (residual risk: see §10) |
| 4 duplicate pages | One data-driven game engine with pluggable modes |
| Random with repeats | Per-device repeat avoidance |
| Separate instructions page | A tutorial inside the first round |
| Spotify-only links | Links to Spotify, YouTube Music, Apple Music and YouTube (user preference) |
| Generic FlutterFlow UI | Original retro-playful identity, accessible, light and dark themes |

## 8. New features

Teams and scoring, hidden-playback flow, animated year reveal, end-of-game recap, repeat avoidance, offline-cached library, paid category packs, non-intrusive ads, and a curation and import tool.

## 9. Music and Spotify integration requirements

- **No Spotify Web API, SDK or OAuth.** Spotify's Developer Policy prohibits games and trivia quizzes on its platform, and playback control requires Premium.
- Songs are opened through **plain public links** (open.spotify.com, music.youtube.com, music.apple.com). The user picks a preferred service in settings, and it works with free tiers.
- Spotify, YouTube and Apple brand and link guidelines must be checked before using their names or logos (**to verify**).
- **Future:** revisit if a music source with legitimate hidden in-app playback for games becomes available.

## 10. Key limitations

1. **The music app may show the title and artist** while playing. Mitigation: hide the phone or use a speaker. This can't be fully solved with links.
2. **Playback needs internet.** The game itself works offline.
3. **Links can break** or be region-locked. A broken link needs a "skip song" action and periodic link checks.
4. **Curation workload:** about 500 verified songs at launch, plus new packs.
5. **No solo or daily mode** at launch (playing alone reveals the answer).
6. **Android only** at launch.
7. **Ads plus a 13+ audience:** EU consent rules, non-personalized ads by default, Play Store content-rating declarations.

## 11. Prioritization (MoSCoW)

### Must have (MVP)

- Guess-the-year group game for 2–8 teams, with precise scoring and a quick-scoring setting.
- Hidden playback flow with "Open song" links (preferred service setting) and "skip song".
- Animated year reveal and scoreboard.
- 3-tap start, remembered last setup, tutorial inside the first round.
- A curated library: **All-time classics, Guilty pleasures, Animated movie songs, The 80s**, plus **Mix everything**, about 100 verified songs each. **All launch categories are free**. Paid packs are additional categories (ARCHITECTURE.md decision D5).
- Curation and import tool (open music metadata such as MusicBrainz → human approval) and remote library updates without an app release.
- Offline-cached library and per-device repeat avoidance.
- Accessibility (contrast, screen-reader labels, large touch targets, reduced motion), light and dark themes, English.

### Should have

- Shareable end-of-game recap image.
- Paid category packs and "unlock all" (Google Play Billing); any purchase removes ads.
- Non-personalized ads only at natural breaks (after a game or on return to the menu), never in a first game, with an EU consent flow.

### Could have

- Solo practice on the honour system (personal best only).
- Private custom song lists.
- A second mode ("Name it": title or artist bonus).
- Dutch localization.

### Future consideration

- iOS release.
- Daily challenge or solo modes, if a hidden-playback music source becomes available.
- Timeline mode with its own original twist.
- Multi-device play (everyone guesses on their own phone).
- Persistent groups and history.

## 12. Success metrics (first 3 months after launch)

| Metric | Target (initial guess) |
|---|---|
| Time from app open to first song | < 30 s for a returning group |
| Games finished / games started | ≥ 70 % |
| Songs skipped for broken links | < 2 % |
| Players returning within 30 days | ≥ 20 % |
| Users buying at least one pack | ≥ 2 % |
| Crash-free sessions | ≥ 99.5 % |
| Play Store rating | ≥ 4.3 |

## 13. Working assumptions (override any time)

- Budget: Google Play $25 one-time (Apple €99 a year only at the iOS launch), hosting **€0–10 a month**.
- Expected play frequency: monthly and around parties and holidays.
- Visual tone: **retro music nostalgia + playful party** (three directions in the design phase).
- No accounts. Local storage for settings, purchases, history and repeat avoidance. The server holds only the song library.
