import { describe, expect, it } from 'vitest';
import { scoreGuess, scoreQuick, totals, winners } from './scoring';

describe('scoreGuess', () => {
  it.each([
    [0, 3],
    [1, 2],
    [2, 2],
    [3, 1],
    [5, 1],
    [6, 0],
    [-1, 2],
    [-2, 2],
    [-5, 1],
    [-6, 0],
  ])('a guess %i years off scores %i', (offset, points) => {
    expect(scoreGuess(1987, 1987 + offset)).toBe(points);
  });
});

describe('scoreQuick', () => {
  it('gives one point to a single closest team', () => {
    expect(scoreQuick(['a'])).toEqual({ a: 1 });
  });

  it('gives one point to each of several closest teams', () => {
    expect(scoreQuick(['a', 'c'])).toEqual({ a: 1, c: 1 });
  });

  it('gives nothing when no team is picked', () => {
    expect(scoreQuick([])).toEqual({});
  });
});

describe('totals', () => {
  it('adds up the rounds and keeps teams without points', () => {
    const rounds = [{ a: 3, b: 0 }, { a: 1, b: 2 }, scoreQuick(['b'])];
    expect(totals(['a', 'b', 'c'], rounds)).toEqual({ a: 4, b: 3, c: 0 });
  });

  it('is zero for every team before the first round', () => {
    expect(totals(['a', 'b'], [])).toEqual({ a: 0, b: 0 });
  });
});

describe('winners', () => {
  it('returns the single highest team', () => {
    expect(winners({ a: 4, b: 7, c: 2 })).toEqual(['b']);
  });

  it('returns all tied teams', () => {
    expect(winners({ a: 5, b: 2, c: 5 })).toEqual(['a', 'c']);
  });

  it('is a shared win when nobody scored', () => {
    expect(winners({ a: 0, b: 0 })).toEqual(['a', 'b']);
  });

  it('returns nobody without teams', () => {
    expect(winners({})).toEqual([]);
  });
});
