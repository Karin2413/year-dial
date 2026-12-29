# Spotify and music-service integration

> Verified against official Spotify pages on 2026-12-29. Re-check before each release.
> Note that the Developer Policy page showed "Effective as of 7 January, 2027".

## 1. Decision

**Year Dial does not use the Spotify Web API, Web Playback SDK, iOS/Android SDK or OAuth: not in the app, and not in the curator tool.** Songs are opened with **plain public links** in the user's own music app.

### Why

| Source | Finding |
|---|---|
| [Spotify Developer Policy](https://developer.spotify.com/policy), §III "Some prohibited applications" | "Do not create a game, including trivia quizzes." |
| Same policy, §III.6 | Prohibits synchronizing sound recordings with visual media |
| [Start/Resume Playback](https://developer.spotify.com/documentation/web-api/reference/start-a-users-playback) | "This API only works for users who have Spotify Premium." |
| Spotify community and third-party sources (not official) | Development mode is limited to about 5 allow-listed users. Extended quota is only for organizations, reportedly with ≥ 250k monthly active users. Music-quiz apps report being refused. |

A guess-the-year game is a trivia game, so any API use risks a revoked key, store takedown or legal issues. **Never add a Spotify API dependency, even "just to look up track IDs".**

## 2. What we do instead

- **Curated links:**
  - **Prefilled** from MusicBrainz URL relationships (CC0 data) where available.
  - **Pasted** by the curator otherwise: the share link copied from the music app, as any user would.
- **Services supported:** Spotify (`open.spotify.com/track/…`), YouTube Music (`music.youtube.com/watch?v=…`), Apple Music (`music.apple.com/…`), YouTube (`www.youtube.com/watch?v=…` or `youtu.be/…`).
- **Preferred service setting.** The default is Spotify. If a song lacks a link for it, the app falls back (ARCHITECTURE.md §3.5).
- **Free tiers work.** Opening a link doesn't need Premium. Free-tier behaviour such as shuffle or ads is up to the service and is out of our control.

## 3. Branding and wording (Spotify Design Guidelines)

From the [Spotify design guidelines](https://developer.spotify.com/documentation/design), Linking section:
- **Link to the Spotify app** on mobile platforms where it exists.
- **Button text:** if Spotify is installed, use **"OPEN SPOTIFY"**, **"PLAY ON SPOTIFY"** or **"LISTEN ON SPOTIFY"**. If it isn't installed, use **"GET SPOTIFY FREE"**.
- **Logo:** if you use the Spotify logo, follow the guidelines (full logo, not the icon alone unless space is limited). We **don't show Spotify metadata** (cover art, Spotify's titles), so the metadata attribution rule doesn't apply. We show our own curated title and artist, and only **after** the reveal.

**Implementation rule:** the play button reads **"Play on Spotify"**, "Play on YouTube Music", "Play on Apple Music" or "Play on YouTube". Use a **generic music/play icon plus the service name in text**, not brand logos, unless each brand's current guidelines are checked and followed (open item before release). We use no colours, typefaces or layouts copied from any of these services.

Whether these guidelines bind apps that don't use the API is **not confirmed**. Following them anyway is low cost and low risk.

## 4. Known limitations (tell users honestly)

1. **The music app shows the title and artist while it plays.** The game asks the host to hide the screen or use a speaker. This can't be prevented with links.
2. **The user leaves our app** to play the song. Our app detects the return and jumps straight to guess entry.
3. **Links can break or be unavailable in some regions.** The "Skip song" action replaces the song, and the curator re-checks links periodically.
4. **We can't control the start point or length** of playback. The host stops the music when the group is ready.

## 5. Future options (not in the MVP)

Hidden in-app playback would need a music source whose terms **explicitly allow games**. Candidates to research one by one: Apple MusicKit, Deezer, YouTube embedded player, licensed preview catalogues. Any of them requires a fresh policy check, documented here, before code is written.
