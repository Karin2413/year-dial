/** Typed calls to the local curator API (proxied by Vite to 127.0.0.1:5174). */
import type { MusicService } from '@year-dial/core';
import type { SongInput, SongStatus } from '../shared/rules';
import type { RecordingSummary, YearSuggestion } from '../server/musicbrainz';
import type { CategorySummary, SongListItem, SongRecord } from '../server/songs';
import type { PublishPreview, PublishResult } from '../server/publish';

export type { CategorySummary, PublishPreview, PublishResult, RecordingSummary, SongListItem };
export type { SongRecord, YearSuggestion };

export interface RecordingDetail {
  summary: RecordingSummary;
  suggestion: YearSuggestion;
  links: Partial<Record<MusicService, string>>;
  existingSongId: string | null;
}

/** An error answer from the API, with the problems to show the curator. */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly problems: string[],
  ) {
    super(message);
  }
}

async function call<T>(method: string, url: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      method,
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
      body: body === undefined ? null : JSON.stringify(body),
    });
  } catch {
    throw new ApiError('The curator API is not running. Start it with npm run dev.', []);
  }
  const data = (await response.json().catch(() => null)) as unknown;
  if (!response.ok) {
    const error = data as { error?: string; problems?: string[] } | null;
    throw new ApiError(
      error?.error ?? `Request failed (${response.status}).`,
      error?.problems ?? [],
    );
  }
  return data as T;
}

const query = (params: Record<string, string | undefined>) => {
  const entries = Object.entries(params).filter((entry): entry is [string, string] => !!entry[1]);
  return entries.length > 0 ? `?${new URLSearchParams(entries).toString()}` : '';
};

export const api = {
  status: () => call<{ musicBrainz: boolean }>('GET', '/api/status'),
  categories: () => call<CategorySummary[]>('GET', '/api/categories'),
  songs: (filter: { category?: string; status?: SongStatus | ''; q?: string }) =>
    call<SongListItem[]>(
      'GET',
      `/api/songs${query({ category: filter.category, status: filter.status || undefined, q: filter.q })}`,
    ),
  song: (id: string) => call<SongRecord>('GET', `/api/songs/${encodeURIComponent(id)}`),
  createSong: (song: SongInput) => call<SongRecord>('POST', '/api/songs', song),
  updateSong: (id: string, song: SongInput) =>
    call<SongRecord>('PUT', `/api/songs/${encodeURIComponent(id)}`, song),
  setStatus: (id: string, status: SongStatus) =>
    call<SongRecord>('POST', `/api/songs/${encodeURIComponent(id)}/status`, { status }),
  search: (q: string) => call<RecordingSummary[]>('GET', `/api/mb/search${query({ q })}`),
  recording: (mbid: string) =>
    call<RecordingDetail>('GET', `/api/mb/recording/${encodeURIComponent(mbid)}`),
  publishPreview: () => call<PublishPreview>('GET', '/api/publish/preview'),
  publish: () => call<PublishResult>('POST', '/api/publish', {}),
};
