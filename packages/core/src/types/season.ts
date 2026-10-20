export type SeasonAwardType = 'player_placement' | 'deck_placement' | 'peak_elo';

/** Compact badge reference attached to leaderboard/deck rows */
export interface SeasonBadgeRef {
  season: number;
  award_type: SeasonAwardType;
  placement: number;
}
