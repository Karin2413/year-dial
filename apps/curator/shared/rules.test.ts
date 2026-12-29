import { describe, expect, it } from 'vitest';
import { approvalProblems, currentYear, saveProblems, type SongInput } from './rules';

const SPOTIFY = 'https://open.spotify.com/track/7GhIk7Il098yCjg4BQjzvb';

function song(overrides: Partial<SongInput> = {}): SongInput {
  return {
    title: 'Neon Skyline',
    artist: 'The Velvet Arcade',
    year: 1985,
    yearVerified: true,
    yearEvidence: null,
    mbid: null,
    notes: '',
    links: { spotify: { url: SPOTIFY, source: 'manual' } },
    categories: ['eighties'],
    ...overrides,
  };
}

describe('approval rules', () => {
  it('approve a complete song', () => {
    expect(approvalProblems(song())).toEqual([]);
  });

  it('need a year', () => {
    expect(approvalProblems(song({ year: null, yearVerified: false }))).toEqual([
      'Year is missing.',
    ]);
  });

  it('need the year to be verified by a human', () => {
    expect(approvalProblems(song({ yearVerified: false }))).toEqual([
      'Tick "Year verified" after checking the year.',
    ]);
  });

  it('need at least one link', () => {
    expect(approvalProblems(song({ links: {} }))).toEqual(['Add at least one link.']);
    expect(approvalProblems(song({ links: { youtube: { url: '  ', source: 'manual' } } }))).toEqual(
      ['Add at least one link.'],
    );
  });

  it('refuse links that are not on the allow-list', () => {
    const links = { spotify: { url: 'https://evil.example/track/1', source: 'manual' as const } };
    expect(approvalProblems(song({ links }))).toEqual([
      'The Spotify link is not an allowed link.',
      'Add at least one link.',
    ]);
  });

  it('refuse a link pasted under the wrong service', () => {
    expect(saveProblems(song({ links: { youtube: { url: SPOTIFY, source: 'manual' } } }))).toEqual([
      'The YouTube link is not an allowed link.',
    ]);
  });

  it('refuse years outside 1900 to this year', () => {
    const message = `Year must be between 1900 and ${currentYear()}.`;
    expect(saveProblems(song({ year: 1899 }))).toEqual([message]);
    expect(saveProblems(song({ year: currentYear() + 1 }))).toEqual([message]);
    expect(saveProblems(song({ year: 1985.5 }))).toEqual([message]);
  });

  it('need a title and artist of at most 200 characters', () => {
    expect(saveProblems(song({ title: '  ', artist: 'x'.repeat(201) }))).toEqual([
      'Title is empty.',
      'Artist is longer than 200 characters.',
    ]);
  });

  it('let a draft be saved without a year or links', () => {
    expect(saveProblems(song({ year: null, yearVerified: false, links: {} }))).toEqual([]);
  });
});
