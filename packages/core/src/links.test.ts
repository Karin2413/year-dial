import { describe, expect, it } from 'vitest';
import { isAllowedLink, MUSIC_SERVICES, pickLink, type MusicService } from './links';

// Made-up identifiers in the right shape.
const TRACK = '0000000000000000000000';
const VIDEO = 'abcDEF_-123';

const good: Record<MusicService, string> = {
  spotify: `https://open.spotify.com/track/${TRACK}`,
  youtubeMusic: `https://music.youtube.com/watch?v=${VIDEO}`,
  appleMusic: 'https://music.apple.com/nl/album/example/1?i=2',
  youtube: `https://www.youtube.com/watch?v=${VIDEO}`,
};

describe('isAllowedLink', () => {
  it.each([
    ['spotify', good.spotify],
    ['spotify', `https://open.spotify.com/intl-nl/track/${TRACK}?si=abc123`],
    ['youtubeMusic', good.youtubeMusic],
    ['youtubeMusic', `https://music.youtube.com/watch?si=x&v=${VIDEO}`],
    ['appleMusic', good.appleMusic],
    ['appleMusic', 'https://music.apple.com/us/song/example/3'],
    ['youtube', good.youtube],
    ['youtube', `https://youtu.be/${VIDEO}?t=10`],
  ] as const)('accepts %s %s', (service, url) => {
    expect(isAllowedLink(service, url)).toBe(true);
  });

  it.each([
    ['spotify', 'javascript:alert(1)'],
    ['spotify', `spotify:track:${TRACK}`],
    ['spotify', 'intent://open.spotify.com/#Intent;end'],
    ['spotify', `http://open.spotify.com/track/${TRACK}`],
    ['spotify', `https://open.spotify.com.evil.io/track/${TRACK}`],
    ['spotify', `https://evil.io/https://open.spotify.com/track/${TRACK}`],
    ['spotify', `https://open.spotify.com@evil.io/track/${TRACK}`],
    ['spotify', `https://evil.io@open.spotify.com/track/${TRACK}`],
    ['spotify', `https://open.spotify.com:8443/track/${TRACK}`],
    ['spotify', `https://evil.io\\@open.spotify.com/track/${TRACK}`],
    ['spotify', `${good.spotify}\n`],
    ['spotify', `https://open.spotify.com/track/${TRACK}0`],
    ['spotify', 'https://open.spotify.com/track/short'],
    ['spotify', `https://open.spotify.com/playlist/${TRACK}`],
    ['youtubeMusic', good.youtube],
    ['youtubeMusic', 'https://music.youtube.com/watch'],
    ['youtubeMusic', 'https://music.youtube.com/watch?v=short'],
    ['youtubeMusic', `https://music.youtube.com/watch?v=${VIDEO}&v=${VIDEO}`],
    ['youtubeMusic', `https://music.youtube.com/playlist?v=${VIDEO}`],
    ['youtubeMusic', `https://music.youtube.com/watch#v=${VIDEO}`],
    ['appleMusic', 'https://music.apple.com/album/example/1'],
    ['appleMusic', 'https://music.apple.com/nl/album/'],
    ['appleMusic', 'https://apple.com/nl/album/example/1'],
    ['youtube', `https://youtube.com.evil.io/watch?v=${VIDEO}`],
    ['youtube', `https://youtu.be/${VIDEO}/more`],
    ['youtube', `https://www.youtube.com/redirect?q=https://evil.io&v=${VIDEO}`],
    ['youtube', ''],
  ] as const)('rejects %s %j', (service, url) => {
    expect(isAllowedLink(service, url)).toBe(false);
  });
});

describe('pickLink', () => {
  it.each(MUSIC_SERVICES)('uses the preferred service %s when present', (service) => {
    expect(pickLink({ links: good }, service)).toEqual({ service, url: good[service] });
  });

  it('falls back in the order Spotify, YouTube Music, Apple Music, YouTube', () => {
    const { spotify, youtubeMusic, appleMusic, youtube } = good;
    expect(pickLink({ links: { youtubeMusic, appleMusic, youtube } }, 'spotify')?.service).toBe(
      'youtubeMusic',
    );
    expect(pickLink({ links: { appleMusic, youtube } }, 'spotify')?.service).toBe('appleMusic');
    expect(pickLink({ links: { youtube } }, 'spotify')?.service).toBe('youtube');
    expect(pickLink({ links: { spotify, youtube } }, 'appleMusic')?.service).toBe('spotify');
  });

  it('skips a link that is not allowed', () => {
    const links = { spotify: 'https://evil.io/track', youtube: good.youtube };
    expect(pickLink({ links }, 'spotify')).toEqual({ service: 'youtube', url: good.youtube });
  });

  it('returns null when there is no usable link', () => {
    expect(pickLink({ links: {} }, 'spotify')).toBeNull();
    expect(pickLink({ links: { spotify: 'javascript:alert(1)' } }, 'spotify')).toBeNull();
  });
});
