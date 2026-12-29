/**
 * The game round flow (ARCHITECTURE.md §3.3) as a pure reducer. An event that does not fit
 * the current phase returns the same state object, so double taps are harmless.
 */
import { z } from 'zod';
import { MIN_YEAR, songSchema, type Song } from './schema';
import { scoreGuess, scoreQuick, totals, type Points, type TeamId } from './scoring';

export const MIN_TEAMS = 2;
export const MAX_TEAMS = 8;
const SAVE_VERSION = 1;

const ACTIVE_PHASES = ['ready', 'listening', 'guessing', 'reveal', 'scored'] as const;

const teamSchema = z.object({ id: z.string().min(1), name: z.string().min(1) });
const pointsSchema = z.record(z.string(), z.number());

const stateSchema = z
  .object({
    mode: z.enum(['precise', 'quick']),
    teams: z.array(teamSchema).min(MIN_TEAMS).max(MAX_TEAMS),
    songs: z.array(songSchema),
    /** Which song is being played, starting at 0. */
    index: z.int().min(0),
    phase: z.enum(['setup', ...ACTIVE_PHASES, 'paused', 'finished']),
    pausedFrom: z.enum(ACTIVE_PHASES).nullable(),
    /** This round's guesses (precise mode). */
    guesses: pointsSchema,
    /** Points of every scored round. Skipped songs add nothing. */
    rounds: z.array(pointsSchema),
  })
  .refine((state) => state.phase === 'finished' || state.index < state.songs.length)
  .refine((state) => (state.phase === 'paused') === (state.pausedFrom !== null));

export type GameState = z.infer<typeof stateSchema>;
export type Team = z.infer<typeof teamSchema>;
export type ScoringMode = GameState['mode'];

export type GameEvent =
  | { type: 'start' }
  | { type: 'openSong' }
  | { type: 'appReturned' }
  | { type: 'tapGuess' }
  | { type: 'submitGuess'; year: number }
  | { type: 'reveal' }
  | { type: 'pickClosest'; teams: readonly TeamId[] }
  | { type: 'next' }
  /** The caller draws the replacement. `null` when no other song is left. */
  | { type: 'skipSong'; replacement: Song | null }
  | { type: 'pause' }
  | { type: 'resume' };

export function createGame(
  setup: { teams: readonly Team[]; mode: ScoringMode },
  songs: readonly Song[],
): GameState {
  const { teams, mode } = setup;
  if (teams.length < MIN_TEAMS || teams.length > MAX_TEAMS) {
    throw new Error(`A game needs ${MIN_TEAMS} to ${MAX_TEAMS} teams`);
  }
  if (new Set(teams.map((team) => team.id)).size !== teams.length) {
    throw new Error('Team ids must be unique');
  }
  if (songs.length === 0) throw new Error('A game needs at least one song');
  return {
    mode,
    teams: [...teams],
    songs: [...songs],
    index: 0,
    phase: 'setup',
    pausedFrom: null,
    guesses: {},
    rounds: [],
  };
}

export function reduce(state: GameState, event: GameEvent): GameState {
  switch (event.type) {
    case 'start':
      return state.phase === 'setup' ? { ...state, phase: 'ready' } : state;
    case 'openSong':
      return state.phase === 'ready' ? { ...state, phase: 'listening' } : state;
    case 'appReturned':
    case 'tapGuess':
      return state.phase === 'listening' && state.mode === 'precise'
        ? { ...state, phase: 'guessing' }
        : state;
    case 'submitGuess':
      return submitGuess(state, event.year);
    case 'reveal':
      return state.phase === 'listening' && state.mode === 'quick'
        ? { ...state, phase: 'reveal' }
        : state;
    case 'pickClosest':
      return pickClosest(state, event.teams);
    case 'next':
      return next(state);
    case 'skipSong':
      return skipSong(state, event.replacement);
    case 'pause': {
      const from = ACTIVE_PHASES.find((phase) => phase === state.phase);
      return from ? { ...state, phase: 'paused', pausedFrom: from } : state;
    }
    case 'resume':
      return state.phase === 'paused' && state.pausedFrom
        ? { ...state, phase: state.pausedFrom, pausedFrom: null }
        : state;
  }
}

export function currentSong(state: GameState): Song | undefined {
  return state.songs[state.index];
}

/** The team whose turn it is to guess. */
export function currentTeam(state: GameState): Team | undefined {
  return state.phase === 'guessing' ? state.teams[Object.keys(state.guesses).length] : undefined;
}

export function scoreboard(state: GameState): Points {
  return totals(
    state.teams.map((team) => team.id),
    state.rounds,
  );
}

export function serialize(state: GameState): string {
  return JSON.stringify({ version: SAVE_VERSION, state });
}

/** `null` when the saved game is damaged or from another version of the app. */
export function deserialize(saved: string): GameState | null {
  const envelope = z.object({ version: z.literal(SAVE_VERSION), state: stateSchema });
  try {
    const result = envelope.safeParse(JSON.parse(saved));
    return result.success ? result.data.state : null;
  } catch {
    return null;
  }
}

function submitGuess(state: GameState, year: number): GameState {
  const team = currentTeam(state);
  const song = currentSong(state);
  if (!team || !song || !Number.isInteger(year) || year < MIN_YEAR) return state;

  const guesses = { ...state.guesses, [team.id]: year };
  if (Object.keys(guesses).length < state.teams.length) return { ...state, guesses };

  const points = Object.fromEntries(
    Object.entries(guesses).map(([id, guess]) => [id, scoreGuess(song.year, guess)]),
  );
  return { ...state, guesses, phase: 'reveal', rounds: [...state.rounds, points] };
}

function pickClosest(state: GameState, picked: readonly TeamId[]): GameState {
  if (state.phase !== 'reveal' || state.mode !== 'quick') return state;
  const known = state.teams.map((team) => team.id).filter((id) => picked.includes(id));
  return { ...state, phase: 'scored', rounds: [...state.rounds, scoreQuick(known)] };
}

function next(state: GameState): GameState {
  // Quick mode must first record who was closest, even if that is nobody.
  const done = state.mode === 'precise' ? 'reveal' : 'scored';
  if (state.phase !== done) return state;
  if (state.index === state.songs.length - 1) return { ...state, phase: 'finished', guesses: {} };
  return { ...state, phase: 'ready', index: state.index + 1, guesses: {} };
}

function skipSong(state: GameState, replacement: Song | null): GameState {
  if (!['ready', 'listening', 'guessing'].includes(state.phase)) return state;
  if (replacement && state.songs.some((song) => song.id === replacement.id)) return state;

  const songs = [...state.songs];
  songs.splice(state.index, 1, ...(replacement ? [replacement] : []));
  const phase = state.index < songs.length ? 'ready' : 'finished';
  return { ...state, songs, phase, guesses: {} };
}
