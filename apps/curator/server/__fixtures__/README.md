# MusicBrainz fixtures

Answers in the JSON format of the MusicBrainz web service (`/ws/2`, `fmt=json`), trimmed to the
fields the curator reads plus a few it ignores. Songs, artists and ids are invented. Tests use
these files and never call MusicBrainz (CLAUDE.md rule 7).

| File | Request |
|---|---|
| `search-neon-skyline.json` | `recording?query=neon skyline` |
| `recording-neon-skyline.json` | `recording/<id>?inc=releases+url-rels+artist-credits`: official and bootleg releases, allowed and refused links |
| `recording-promo-only.json` | Only a promotional release, so the year comes from `first-release-date` |
| `recording-no-dates.json` | No releases and no dates |
