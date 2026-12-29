import { describe, expect, it } from 'vitest';
import {
  createGame,
  currentSong,
  currentTeam,
  deserialize,
  reduce,
  scoreboard,
  serialize,
  type GameEvent,
  type GameState,
  type ScoringMode,
} from './game';
import type { Song } from './schema';

// Invented fixture data: these are not real songs or links.
function song(n: number, year = 1990): Song {
  return {
    id: `s_${String(n).padStart(8, '0')}`,
    title: `Song ${n}`,
    artist: 'The Example Band',
    year,
    links: { youtube: 'https://youtu.be/abcDEF_-123' },
  };
}

const teams = [
  { id: 'a', name: 'Team 1' },
  { id: 'b', name: 'Team 2' },
  { id: 'c', name: 'Team 3' },
];

const songs = (count: number) => Array.from({ length: count }, (_, n) => song(n));
const newGame = (mode: ScoringMode = 'precise', count = 3) =>
  createGame({ teams, mode }, songs(count));
const play = (state: GameState, ...events: GameEvent[]) => events.reduce(reduce, state);
const guess = (year: number): GameEvent => ({ type: 'submitGuess', year });

const start: GameEvent = { type: 'start' };
const open: GameEvent = { type: 'openSong' };
const back: GameEvent = { type: 'appReturned' };
const next: GameEvent = { type: 'next' };
const reveal: GameEvent = { type: 'reveal' };
const pause: GameEvent = { type: 'pause' };
const resume: GameEvent = { type: 'resume' };
const skip = (replacement: Song | null): GameEvent => ({ type: 'skipSong', replacement });
const closest = (...ids: string[]): GameEvent => ({ type: 'pickClosest', teams: ids });

/** One state in every phase. */
const precise = {
  setup: newGame(),
  ready: play(newGame(), start),
  listening: play(newGame(), start, open),
  guessing: play(newGame(), start, open, back),
  reveal: play(newGame(), start, open, back, guess(1990), guess(1992), guess(1980)),
  paused: play(newGame(), start, pause),
  finished: play(newGame('precise', 1), start, open, back, guess(1), guess(1990), guess(1990)),
};
const finished = play(
  newGame('precise', 1),
  start,
  open,
  back,
  guess(1990),
  guess(1990),
  guess(1990),
  next,
);

describe('createGame', () => {
  it('starts in setup', () => {
    expect(newGame()).toMatchObject({ phase: 'setup', index: 0, rounds: [] });
  });

  it('allows 2 to 8 teams', () => {
    const many = Array.from({ length: 9 }, (_, n) => ({ id: `${n}`, name: `Team ${n}` }));
    const create = (count: number) =>
      createGame({ teams: many.slice(0, count), mode: 'precise' }, songs(1));
    expect(() => create(1)).toThrow();
    expect(() => create(2)).not.toThrow();
    expect(() => create(8)).not.toThrow();
    expect(() => create(9)).toThrow();
  });

  it('refuses duplicate team ids and an empty song list', () => {
    const twice = [teams[0]!, teams[0]!];
    expect(() => createGame({ teams: twice, mode: 'precise' }, songs(1))).toThrow();
    expect(() => createGame({ teams, mode: 'precise' }, [])).toThrow();
  });
});

describe('precise mode', () => {
  it('goes from ready to listening to guessing', () => {
    expect(precise.ready.phase).toBe('ready');
    expect(precise.listening.phase).toBe('listening');
    expect(precise.guessing.phase).toBe('guessing');
  });

  it('also reaches guessing by tapping', () => {
    expect(play(precise.listening, { type: 'tapGuess' }).phase).toBe('guessing');
  });

  it('asks each team in turn, then reveals and scores', () => {
    let state = precise.guessing;
    expect(currentTeam(state)?.id).toBe('a');
    state = play(state, guess(1990));
    expect(currentTeam(state)?.id).toBe('b');
    state = play(state, guess(1992), guess(1980));
    expect(state.phase).toBe('reveal');
    expect(currentTeam(state)).toBeUndefined();
    expect(state.rounds).toEqual([{ a: 3, b: 2, c: 0 }]);
  });

  it.each([1899, 1990.5, Number.NaN])('ignores the impossible guess %s', (year) => {
    expect(reduce(precise.guessing, guess(year))).toBe(precise.guessing);
  });

  it('moves to the next song with fresh guesses', () => {
    const state = play(precise.reveal, next);
    expect(state).toMatchObject({ phase: 'ready', index: 1, guesses: {} });
    expect(currentSong(state)?.id).toBe(song(1).id);
  });

  it('plays a full 10-song game with 3 teams', () => {
    let state = play(newGame('precise', 10), start);
    for (let round = 0; round < 10; round++) {
      expect(state.index).toBe(round);
      state = play(state, open, back, guess(1990), guess(1991), guess(2000), next);
    }
    expect(state.phase).toBe('finished');
    expect(scoreboard(state)).toEqual({ a: 30, b: 20, c: 0 });
  });
});

describe('quick mode', () => {
  const listening = play(newGame('quick'), start, open);

  it('skips guessing', () => {
    expect(reduce(listening, back)).toBe(listening);
    expect(reduce(listening, { type: 'tapGuess' })).toBe(listening);
    expect(reduce(listening, reveal).phase).toBe('reveal');
  });

  it('needs the closest teams before the next song', () => {
    const revealed = play(listening, reveal);
    expect(reduce(revealed, next)).toBe(revealed);
    const scored = play(revealed, closest('b', 'b', 'nobody'));
    expect(scored).toMatchObject({ phase: 'scored', rounds: [{ b: 1 }] });
    expect(reduce(scored, closest('a'))).toBe(scored);
    expect(play(scored, next)).toMatchObject({ phase: 'ready', index: 1 });
  });

  it('allows that nobody was closest', () => {
    const state = play(listening, reveal, closest());
    expect(state.rounds).toEqual([{}]);
    expect(scoreboard(state)).toEqual({ a: 0, b: 0, c: 0 });
  });
});

describe('skipping a song', () => {
  it.each(['ready', 'listening', 'guessing'] as const)('replaces it from %s', (phase) => {
    const state = play(precise[phase], skip(song(50)));
    expect(state).toMatchObject({ phase: 'ready', index: 0, guesses: {}, rounds: [] });
    expect(currentSong(state)?.id).toBe(song(50).id);
    expect(state.songs).toHaveLength(3);
  });

  it('drops guesses already made for that song', () => {
    const state = play(precise.guessing, guess(1990), skip(song(50)), open, back);
    expect(currentTeam(state)?.id).toBe('a');
  });

  it('refuses a song that is already in the game', () => {
    expect(reduce(precise.ready, skip(song(2)))).toBe(precise.ready);
  });

  it('shortens the game when no replacement is left', () => {
    const state = play(precise.ready, skip(null));
    expect(state).toMatchObject({ phase: 'ready', index: 0 });
    expect(state.songs.map((s) => s.id)).toEqual([song(1).id, song(2).id]);
  });

  it('finishes the game when the last song cannot be replaced', () => {
    const state = play(newGame('precise', 1), start, skip(null));
    expect(state.phase).toBe('finished');
  });
});

describe('pause and resume', () => {
  it.each(['ready', 'listening', 'guessing', 'reveal'] as const)('returns to %s', (phase) => {
    const paused = play(precise[phase], pause);
    expect(paused.phase).toBe('paused');
    expect(play(paused, resume)).toEqual(precise[phase]);
  });

  it('ignores game events while paused', () => {
    const paused = play(precise.listening, pause);
    for (const event of [back, open, next, reveal, pause, skip(null), guess(1990)]) {
      expect(reduce(paused, event)).toBe(paused);
    }
  });
});

describe('events that do not fit the phase', () => {
  const events: GameEvent[] = [
    start,
    open,
    back,
    { type: 'tapGuess' },
    guess(1990),
    reveal,
    closest('a'),
    next,
    skip(song(50)),
    pause,
    resume,
  ];
  const fits: Record<string, GameEvent['type'][]> = {
    setup: ['start'],
    ready: ['openSong', 'skipSong', 'pause'],
    listening: ['appReturned', 'tapGuess', 'skipSong', 'pause'],
    guessing: ['submitGuess', 'skipSong', 'pause'],
    reveal: ['next', 'pause'],
    finished: [],
  };

  it.each(Object.keys(fits))('leaves %s unchanged', (phase) => {
    const state = phase === 'finished' ? finished : precise[phase as keyof typeof precise];
    for (const event of events.filter((e) => !fits[phase]!.includes(e.type))) {
      expect(reduce(state, event), event.type).toBe(state);
    }
  });
});

describe('saving a game', () => {
  it.each(Object.entries(precise))('restores a game saved in %s', (_phase, state) => {
    expect(deserialize(serialize(state))).toEqual(state);
  });

  it.each([
    ['text that is not JSON', 'not json'],
    ['another save version', JSON.stringify({ version: 2, state: precise.ready })],
    [
      'a position past the last song',
      JSON.stringify({ version: 1, state: { ...precise.ready, index: 9 } }),
    ],
    [
      'a pause without a phase to return to',
      JSON.stringify({ version: 1, state: { ...precise.ready, phase: 'paused' } }),
    ],
  ])('rejects %s', (_label, saved) => {
    expect(deserialize(saved)).toBeNull();
  });
});
