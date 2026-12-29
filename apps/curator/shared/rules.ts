/**
 * Song rules shared by the curator API and UI, so both decide the same way.
 * Approving needs a verified year and at least one allowed link (DATABASE.md §2).
 */
import { isAllowedLink, MIN_YEAR, MUSIC_SERVICES, type MusicService } from '@year-dial/core';

export const CATEGORY_TARGET = 100;

export const SERVICE_LABELS: Record<MusicService, string> = {
  spotify: 'Spotify',
  youtubeMusic: 'YouTube Music',
  appleMusic: 'Apple Music',
  youtube: 'YouTube',
};

export type SongStatus = 'draft' | 'approved' | 'retired';
export type LinkSource = 'musicbrainz' | 'manual';

export interface SongLinkInput {
  url: string;
  source: LinkSource;
}

/** What the editor sends to the API when saving. */
export interface SongInput {
  title: string;
  artist: string;
  year: number | null;
  yearVerified: boolean;
  /** Release evidence shown when the year was suggested, kept for later checks. */
  yearEvidence: unknown;
  mbid: string | null;
  notes: string;
  links: Partial<Record<MusicService, SongLinkInput>>;
  categories: string[];
}

export function currentYear(): number {
  return new Date().getUTCFullYear();
}

/** Problems that block saving at all, even as a draft. */
export function saveProblems(song: SongInput): string[] {
  const problems: string[] = [];
  for (const [field, value] of [
    ['Title', song.title],
    ['Artist', song.artist],
  ] as const) {
    if (value.trim().length === 0) problems.push(`${field} is empty.`);
    else if (value.trim().length > 200) problems.push(`${field} is longer than 200 characters.`);
  }
  if (song.year !== null && !isValidYear(song.year)) {
    problems.push(`Year must be between ${MIN_YEAR} and ${currentYear()}.`);
  }
  for (const service of MUSIC_SERVICES) {
    const url = song.links[service]?.url.trim();
    if (url && !isAllowedLink(service, url)) {
      problems.push(`The ${SERVICE_LABELS[service]} link is not an allowed link.`);
    }
  }
  return problems;
}

/** Everything that must be true before a song can be approved. Empty means it can. */
export function approvalProblems(song: SongInput): string[] {
  const problems = saveProblems(song);
  if (song.year === null) problems.push('Year is missing.');
  else if (!song.yearVerified) problems.push('Tick "Year verified" after checking the year.');
  const hasAllowedLink = MUSIC_SERVICES.some((service) => {
    const url = song.links[service]?.url.trim();
    return url !== undefined && isAllowedLink(service, url);
  });
  if (!hasAllowedLink) {
    problems.push('Add at least one link.');
  }
  return problems;
}

function isValidYear(year: number): boolean {
  return Number.isInteger(year) && year >= MIN_YEAR && year <= currentYear();
}
