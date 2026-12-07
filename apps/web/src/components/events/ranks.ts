import type { StandingsEntry } from '../../services/api';

const RANK_COLORS = ['text-rarity-mythic', 'text-rarity-rare', 'text-rarity-uncommon'];

/** The text colour of a place: first mythic, second rare, third uncommon, the rest quiet. */
export const rankColor = (rank: number) => RANK_COLORS[rank - 1] ?? 'text-text-tertiary';

/** Standings best first; players level on points keep the order they came in. */
export const byPoints = (standings: StandingsEntry[]) => [...standings].sort((a, b) => b.total_points - a.total_points);

/** How far each player moved between two standings (up is positive), and who moved the most. */
export function rankMoves(before: StandingsEntry[], after: StandingsEntry[]): { deltas: Record<string, number>; topMoverId: string | null } {
  const deltas: Record<string, number> = {};
  after.forEach((entry, index) => {
    const was = before.findIndex((candidate) => candidate.player_id === entry.player_id);
    if (was >= 0) deltas[entry.player_id] = was - index;
  });
  let topMoverId: string | null = null;
  let furthest = 0;
  for (const [id, delta] of Object.entries(deltas)) {
    if (Math.abs(delta) > furthest) {
      furthest = Math.abs(delta);
      topMoverId = id;
    }
  }
  return { deltas, topMoverId };
}

/** "3 rounds", "1 point" */
export const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

/** A draft player's record: wins, then the rounds they played and did not win. */
export const draftRecord = (entry: StandingsEntry) => `${entry.wins}–${entry.round_points.length - entry.wins}`;
