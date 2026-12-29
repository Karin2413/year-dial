/** Scoring rules (ARCHITECTURE.md §3.3). */

export type TeamId = string;

/** Points per team, for one round or for a whole game. */
export type Points = Record<TeamId, number>;

/** Precise mode: exact 3 points, within 2 years 2, within 5 years 1, otherwise 0. */
export function scoreGuess(year: number, guess: number): 0 | 1 | 2 | 3 {
  const difference = Math.abs(guess - year);
  if (difference === 0) return 3;
  if (difference <= 2) return 2;
  if (difference <= 5) return 1;
  return 0;
}

/** Quick mode: each team the host picks as closest gets 1 point. */
export function scoreQuick(closest: readonly TeamId[]): Points {
  return Object.fromEntries(closest.map((team) => [team, 1]));
}

/** Every team is listed, including those that never scored. */
export function totals(teams: readonly TeamId[], rounds: readonly Points[]): Points {
  return Object.fromEntries(
    teams.map((team) => [team, rounds.reduce((sum, round) => sum + (round[team] ?? 0), 0)]),
  );
}

/** All teams with the highest total. More than one means a shared win. */
export function winners(scores: Points): TeamId[] {
  const best = Math.max(...Object.values(scores));
  return Object.keys(scores).filter((team) => scores[team] === best);
}
