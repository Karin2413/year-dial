# Design System — "Disco Jukebox"

> Status: **Direction approved (2026-12-29)**: option F from the design canvas.
> Canvas: https://claude.ai/artifact/HrQTN3nX2PvJ6QqGjg6jXb (page "Round 2", column F).
> This is an original identity. Do not reuse Spotify's visual language (dark green, circular album art grids) or the reference APK's assets.

## 1. Personality

A glowing jukebox on a night-time dance floor. **Glamorous, warm, playful, never childish.** It isn't tied to one decade, so it fits every category. The UI is dark first (parties happen in dim rooms), with a light theme for daytime and outdoor use.

Copy voice: short, upbeat, music-flavoured ("Choose a record", "Next record", "Now spinning from"). No jargon, no exclamation-mark spam (at most one per screen).

## 2. Colour tokens

All text and control pairs below are verified against WCAG 2.2 AA: text needs ≥ 4.5:1 (≥ 3:1 at 24 px or larger), and control boundaries need ≥ 3:1.

### Dark theme (default)

| Token | Hex | Use | Contrast |
|---|---|---|---|
| `bg` | `#1E0B2B` | Screen background | — |
| `surface` | `#2D1440` | Cards, list rows, unselected controls | — |
| `border` | `#8A6AA3` | Interactive control outlines (**never** `#5B3A73`, which is only 1.8:1) | 3.6:1 on surface |
| `border-subtle` | `#5B3A73` | Decorative dividers only, never the only cue | decorative |
| `text` | `#FFF4E6` | Primary text | 17.0:1 on bg |
| `text-muted` | `#C9B3D9` | Secondary text, labels | 8.5:1 on surface |
| `gold` | `#F5C542` | Primary brand, year display, primary buttons (text `bg` on it) | 10.1:1 / 11.4:1 |
| `coral` | `#FF6B6B` | Accent, the "start" action, team 1 | 5.9:1 on surface |
| `mint` | `#5EEAD4` | Accent, selected state, team 2 | 11.0:1 on surface |
| `on-accent` | `#1E0B2B` | Text on gold, coral or mint fills | ≥ 6.6:1 |

### Light theme

| Token | Hex | Use | Contrast |
|---|---|---|---|
| `bg` | `#FFF4E6` | Screen background | — |
| `surface` | `#FFFFFF` | Cards, rows | — |
| `border` | `#8C76A0` | Control outlines | 4.0:1 on surface |
| `text` | `#1E0B2B` | Primary text | 17.0:1 |
| `text-muted` | `#5E4A6E` | Secondary text | 7.2:1 on bg |
| `brand` | `#6B2C91` | Headings, primary buttons (white text) | 8.1:1 on bg |
| `gold-ink` | `#9A6700` | Year text on white | 4.9:1 |
| `coral-ink` | `#B4232F` | Coral as text | 6.5:1 |
| `mint-ink` | `#0F766E` | Mint as text | 5.5:1 |

### Team colours (max 8 teams)

Coral, mint, gold, lilac `#C4A1FF`, sky `#7CC4FF`, peach `#FFB27A`, lime `#B8E986`, pink `#FF9AD5`. **Every team also has a number badge and a name**, so colour is never the only cue.

## 3. Typography

| Role | Font | Size / line height | Notes |
|---|---|---|---|
| Display (year reveal) | Righteous | 72–80 / 1.0 | Gold, soft glow in the dark theme |
| H1 | Righteous | 40 / 1.05 | One per screen |
| Button large | Righteous | 22 / 1 | |
| Body | DM Sans 500 | 16 / 1.4 | |
| Song title | DM Sans 700 | 18 / 1.3 | |
| Label (overline) | DM Sans 700 | 13 / 1.2, +1.6 px tracking, uppercase | `text-muted` |
| Small | DM Sans 500 | 14 / 1.4 | Minimum size for any text |

Both fonts are on Google Fonts under the SIL Open Font License. **Bundle them in the app** rather than downloading at runtime, so they work offline. Respect the system font scale up to 200 %: layouts must reflow, not clip.

## 4. Spacing, shape and elevation

- **Spacing scale (px):** 4, 8, 10, 12, 16, 18, 20, 24, 32, 40. Screen padding is 20, the gap between sections 18.
- **Radii:**
  - Pill: full height / 2, for buttons, chips and team rows.
  - Card: 16.
  - **Arch:** top radius = width / 2, bottom 18. This is the signature shape, used **only** for the hero (setup header, reveal window).
- **Neon tubes:** concentric 4 px borders in coral → gold → mint around the arch. Use them on the reveal only.
- **Glow:** `0 0 24–30px rgba(accent, .35–.5)` on the primary button and the year. **No gradient washes.**
- **Touch targets** are at least 44 × 44, and primary actions 64 high.

## 5. Components

| Component | Spec |
|---|---|
| **PrimaryButton** | 64 high pill, `gold` or `coral` fill, `on-accent` Righteous 22. Pressed: scale .97. Disabled: 40 % opacity plus an explanation nearby. |
| **SecondaryButton** | 54 high, `surface` fill, 2 px `border`, DM Sans 600 15. |
| **IconButton** | 44 circle, `surface` fill, 2 px `border`, `aria-label` required. |
| **TeamChip** | 44 high pill, `surface` fill, 2 px team-colour border, 10 px dot plus name. Long-press or tap to rename or remove. |
| **CategoryCard** | Grid of 2. The selected item is filled `gold` with `on-accent` text **and** a check icon. "Mix everything" spans both columns. |
| **SegmentedPills** | Song count 5 / 10 / 20, single select. Selected: `mint` border, `mint` text and a 16 % `mint` fill. |
| **ArchHero** | An arch container with a title and subtitle, on setup and home. |
| **YearReveal** | The arch window with 3 neon tubes, an overline, the year (display) and the song title and artist. |
| **YearPicker** | (Guess entry) a large wheel or drum of years, with ±1 and ±10 step buttons for accessibility, and the current team's colour and name on top. |
| **ScoreRow** | 56 high pill. The best row is filled with its team colour and a "Spot on" badge, others are `surface` with a team-colour border, points in Righteous 22. |
| **SongPlayCard** | The neutral "Song 3 of 10" state with an "Open song" button and the service icon. It never shows the title before the reveal. |
| **States** | Loading (spinning record), Empty, Offline banner ("Library saved: you can play, but songs need internet to open"), Error (friendly text plus retry). Each has an illustration-free, text-first layout. |

## 6. Motion

| Moment | Motion | Duration |
|---|---|---|
| Screen change | Fade + 12 px slide | 220 ms, ease-out |
| Year reveal | Tubes switch on one by one, then the year scales from .85 with a glow | 300 / 600 / 900 ms, year 800 ms |
| Points | Count up, the winning row pulses once | 400 ms |
| Button press | Scale .97 | 90 ms |

**Reduced motion** (OS setting): no scale or slide. A cross-fade of at most 150 ms is allowed, and the final state shows immediately. Optional haptic tick on the reveal (also off when the user disables haptics).

## 7. Accessibility rules

- Every interactive element is a real button or control with an accessible name, and its focus order matches the visual order.
- A visible focus ring: 3 px `mint` outline, offset 2.
- Screen-reader announcements: the reveal says "Released in 1987. Lisa scores 3 points, spot on." in one live-region message.
- Never encode meaning by colour alone (team number badges, check icons, text labels).
- Support the system font scale and the light/dark preference, with a manual override in settings.
- No time limits on guess entry.
