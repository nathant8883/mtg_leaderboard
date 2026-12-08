/** `GET /power/decks/{id}` and `GET /power/rankings`: mirrors backend/app/schemas/power.py */

export interface PowerDot {
  deck_id: string;
  player_id: string;
  power: number;
}

export type PowerComponentKey = 'fast_mana' | 'tutors' | 'interaction' | 'free_interaction' | 'draw_engines' | 'ramp';

export interface PowerComponent {
  key: PowerComponentKey | string;
  count: number;
  /** Empty when the list is hidden from this viewer */
  cards: string[];
}

export interface PowerSaltItem {
  kind: 'combo' | 'card';
  cards: string[];
  /** 0 to 4 */
  salt: number;
}

export interface PowerSalt {
  top: number;
  items: PowerSaltItem[];
}

export interface PowerOpponent {
  deck_id: string;
  deck_name: string;
  player_name: string;
  commander_image_url: string | null;
  games: number;
  wins: number;
  their_wins: number;
}

/** `GET /power/decks/{id}`: always all-time */
export interface DeckPower {
  /** 1 to 10, one decimal; null with no list and no games */
  power: number | null;
  /** The list score; null with no list */
  list: number | null;
  /** Power from results alone; null with no games */
  results: number | null;
  games: number;
  wins: number;
  expected_wins: number | null;
  /** Place among the pod's decks; null when not ranked */
  rank: number | null;
  ranked_of: number;
  pod: PowerDot[];
  card_count: number | null;
  components: PowerComponent[];
  salt: PowerSalt | null;
  opponents: PowerOpponent[];
  cards_hidden: boolean;
}

export interface PowerSeason {
  number: number;
  label: string;
}

export interface PowerRankedDeck {
  deck_id: string;
  deck_name: string;
  commander: string;
  commander_image_url: string | null;
  player_id: string;
  player_name: string;
  power: number;
  bracket: number | null;
}

/** `GET /power/rankings?season=all|current`: power, highest first */
export interface PowerRankings {
  current_season: PowerSeason | null;
  decks: PowerRankedDeck[];
}
