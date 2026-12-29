/**
 * Which music links may be stored and opened (SECURITY.md §3), and which one to open.
 *
 * URLs are matched as text on purpose: the built-in `URL` class behaves differently in
 * React Native and Node, and it rewrites some malformed input into something valid.
 */

/** In fallback order (ARCHITECTURE.md §3.5). */
export const MUSIC_SERVICES = ['spotify', 'youtubeMusic', 'appleMusic', 'youtube'] as const;
export type MusicService = (typeof MUSIC_SERVICES)[number];

export type SongLinks = Partial<Record<MusicService, string | undefined>>;

export interface PickedLink {
  service: MusicService;
  url: string;
}

interface UrlParts {
  host: string;
  path: string;
  query: string;
}

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;

const RULES: Record<MusicService, (url: UrlParts) => boolean> = {
  spotify: ({ host, path }) =>
    host === 'open.spotify.com' && /^\/(intl-[a-z-]+\/)?track\/[A-Za-z0-9]{22}$/.test(path),
  youtubeMusic: (url) => url.host === 'music.youtube.com' && isWatchUrl(url),
  appleMusic: ({ host, path }) =>
    host === 'music.apple.com' && /^\/[a-z]{2}\/(album|song)\/./.test(path),
  youtube: (url) =>
    (url.host === 'www.youtube.com' && isWatchUrl(url)) ||
    (url.host === 'youtu.be' && VIDEO_ID.test(url.path.slice(1))),
};

export function isAllowedLink(service: MusicService, url: string): boolean {
  const parts = parseHttpsUrl(url);
  return parts !== null && RULES[service](parts);
}

/** The preferred service first, then the others in fallback order. */
export function pickLink(song: { links: SongLinks }, preferred: MusicService): PickedLink | null {
  for (const service of [preferred, ...MUSIC_SERVICES]) {
    const url = song.links[service];
    if (url !== undefined && isAllowedLink(service, url)) return { service, url };
  }
  return null;
}

function parseHttpsUrl(url: string): UrlParts | null {
  // Whitespace and backslashes are read differently by different URL parsers.
  if (/[\s\\]/.test(url)) return null;
  // The host may not contain "@" or ":", so user names and ports are rejected.
  const match = /^https:\/\/([a-z0-9.-]+)(\/[^?#]*)(?:\?([^#]*))?(?:#.*)?$/.exec(url);
  if (match === null) return null;
  const [, host = '', path = '', query = ''] = match;
  return { host, path, query };
}

function isWatchUrl({ path, query }: UrlParts): boolean {
  const ids = query.split('&').filter((part) => part.startsWith('v='));
  return path === '/watch' && ids.length === 1 && VIDEO_ID.test(ids[0]?.slice(2) ?? '');
}
