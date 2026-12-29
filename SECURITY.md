# Security and privacy

## 1. Principles

- **Collect as little as possible.** No accounts, no names or emails, no location, no contacts, no microphone.
- **Everything personal stays on the device.** Team names never leave the phone (not even in crash reports).
- **Fail safe.** A bad or missing library update never breaks a game. Ads or purchases failing never blocks play.

## 2. Threat model (MVP)

| Threat | Mitigation |
|---|---|
| Tampered library on the CDN (malicious links or content) | sha256 per category file from the manifest; zod validation; **link host allow-list** before any `openURL`; HTTPS only |
| Compromised GitHub account → malicious publish | 2FA on GitHub and Cloudflare; branch protection on `main`; the curator's publish diff is reviewed before commit |
| Curator tool exposed on the network | Binds to `127.0.0.1` only; never deployed; no remote endpoints |
| Secrets leaking into the repository | `.env` is gitignored; `.env.example` holds placeholders; the app contains only public client keys; a secret scan runs in CI (gitleaks) |
| Arbitrary URL opening (open redirect, intent schemes) | Only `https:` URLs on the allow-listed hosts; no `intent:`, `market:` or custom schemes |
| Receipt fraud on purchases | RevenueCat validates receipts server-side; the entitlement cache is only a hint, refreshed on launch |
| Crash reports carrying personal data | Sentry: `sendDefaultPii: false`; scrub team names from breadcrumbs; no session replay or screenshots |
| Dependency supply chain | Lockfile committed; `npm audit` in CI; Expo SDK upgrades about 3 times a year; minimal dependencies (ARCHITECTURE.md §3.1) |

## 3. Link host allow-list (in `packages/core/links.ts`)

| Service | Allowed host | Path pattern |
|---|---|---|
| spotify | `open.spotify.com` | `^/(intl-[a-z-]+/)?track/[A-Za-z0-9]{22}` |
| youtubeMusic | `music.youtube.com` | `^/watch` with a `v` query of 11 characters |
| appleMusic | `music.apple.com` | `^/[a-z]{2}/(album\|song)/` |
| youtube | `www.youtube.com`, `youtu.be` | `/watch?v=` (11 characters) or `/<11 characters>` |

Anything else is rejected by both the curator (when saving) and the app (on download and again before opening).

## 4. Privacy and compliance

- **GDPR (EU, the developer's home market):**
  - **Ads:** Google UMP consent flow before any ad request, and non-personalized ads only. The user can reopen the privacy options from Settings ("Privacy choices").
  - **Crash reporting:** treated as legitimate interest with minimal technical data. **Open decision before release:** confirm this or put it behind consent. Document the choice here.
- **Audience:** 13+, not directed at children. Play Console target-audience declaration is "13–15, 16–17, 18+". No child-directed marketing.
- **Play Console Data safety form:** must declare
  - device and app identifiers (AdMob, RevenueCat, Sentry);
  - purchase history (RevenueCat / Google Play);
  - crash logs and diagnostics (Sentry);
  - no data sold, data encrypted in transit, no account so no deletion request flow (state that uninstalling deletes local data).
- **Privacy policy:** `docs/legal/privacy.md`, published at `https://<library-host>/privacy`, and linked in the store listing and in Settings.
- **Content rating:** complete the IARC questionnaire honestly (ads present, in-app purchases, no user-generated content).

## 5. Secure development rules

- Never commit `.env`, keystores, `google-services.json` or service-account JSON. Use EAS-managed credentials for signing.
- Release builds: disable dev menus and remove `console.log` (babel plugin). Sentry source maps are uploaded through the EAS build hook, never shipped.
- New permissions in `app.config.ts` need a note in this file. **The expected permissions are only** `INTERNET`, `ACCESS_NETWORK_STATE`, the ads ID (`AD_ID`, added by the ads SDK) and billing.
- The MusicBrainz contact detail lives only in the curator `.env`, never in shared code.
