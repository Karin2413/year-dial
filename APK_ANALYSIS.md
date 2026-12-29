# APK Analysis — Reference App "MelodyMaven"

> Functional reference only. No code, artwork, branding or assets from this APK are reused.
> The original file `MelodyMaven-release (3).apk` was not modified.

## Method

- The APK was copied to an isolated scratch folder (SHA-256 `fe4cd361ff60979f8d9037cc22bf24480583a3514947bdd0abbf4c7cae315b28`).
- **Static analysis only**: archive listing, binary `AndroidManifest.xml` decoding and string extraction from the compiled Dart snapshot (`lib/arm64-v8a/libapp.so`).
- The app was **not installed or run**. There is no emulator in this environment, so screen layouts, animations and runtime behaviour are not observed.

Legend: ✅ verified from the binary · ❓ assumption or inference

## Identity and build

| Item | Finding | |
|---|---|---|
| Name / package | MelodyMaven, `com.mycompany.melodymaven` (FlutterFlow default package naming) | ✅ |
| Version | 1.0.0 (versionCode 1), minSdk 21, targetSdk 34 | ✅ |
| Framework | Flutter, generated with **FlutterFlow** (`flutter_flow/*`, `FFButtonWidget`, empty placeholder asset folders) | ✅ |
| Routing | `go_router`, deep link scheme `melodymaven://melodymaven.com` (custom scheme with `autoVerify`, which is ineffective) | ✅ |
| ABIs | arm64-v8a, armeabi-v7a, x86_64 | ✅ |

## Permissions

`INTERNET` and `ACCESS_NETWORK_STATE` only, plus an internal non-exported receiver permission. This is minimal and appropriate. ✅

## Architecture and integrations

| Component | Use | |
|---|---|---|
| Firebase Firestore | Song data in 4 collections: `top_2000`, `eurovision`, `disney_complete`, `guilty_pleasures` | ✅ |
| Firebase Remote Config, Performance, Sessions | Telemetry and config | ✅ |
| Firebase Auth | **Not present**, so there are no user accounts | ✅ |
| `url_launcher` | Opens each song's `link` field externally (Spotify per UI copy) | ✅ |
| Spotify SDK / Web API | **None**. No OAuth, no API calls, no playback control | ✅ |
| Audio playback library | **None**. The app plays no audio itself | ✅ |
| `shared_preferences`, `path_provider`, `provider`, `google_fonts`, `font_awesome_flutter`, `auto_size_text` | Standard FlutterFlow utilities | ✅ |

Record fields: only `link` was confirmed. Title, artist and year fields are likely but unconfirmed. ❓

## Screens and navigation

```
/menuStart → /instructions → /chooseCategory → /pickRandomSong{Top2000|Eurovision|Disney|Guilty}
```

There are 6 pages. Four of them are near-identical copies, one per category. ✅

UI copy found: "Choose your music category!", "Hit play and start guessing!", "Test your knowledge or take a wild guess.", "Guess the Song:", "Next Track, Please!", "Get lost in the melody and let your creativity shine.", "Pump up the volume and let the music flow from Spotify." ✅

## Inferred user journey ❓

1. Open the app, go to the start menu, optionally read instructions.
2. Choose one of 4 categories.
3. Tap "Next Track", and a random song from that category opens in Spotify or a browser.
4. The group guesses out loud. The app has no scoring, players, rounds, timer or reveal.

## Strengths

- A simple, social concept with almost no friction.
- Fun themed categories.
- Minimal permissions.

## Weaknesses and usability issues

- **Leaving the app to play music** breaks the flow, and the music app shows title, artist and artwork, which **spoils the answer**.
- There's no game structure: no teams, scoring, rounds or reveal moment.
- Random selection with no repeat protection ❓.
- Four duplicated pages instead of one data-driven screen, which is hard to maintain.
- A hand-maintained song list, dependent on the curator.
- No accessibility work is evident. Generic FlutterFlow UI. An AI-generated launcher icon.
- A non-functional deep-link configuration.
- Firebase telemetry with no evident privacy disclosure ❓.

## Opportunities

- Add real game structure: teams, hidden playback, guess entry, a reveal and scoring.
- One data-driven category screen.
- Curated, verified metadata (especially the **release year**).
- Repeat avoidance, offline-cached library, a polished original identity.

## Platform constraint discovered during discovery

Spotify's Developer Policy (section III) prohibits "a game, including trivia quizzes" built on the Spotify Platform. Playback control also requires Premium. The new app therefore uses **plain external links only**, as the reference does, and no Spotify API. See `PRODUCT.md`.
