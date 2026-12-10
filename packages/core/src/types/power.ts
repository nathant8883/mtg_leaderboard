/** `GET /power/decks/{id}` and `GET /power/rankings`: mirrors backend/app/schemas/power.py */

export interface PowerDot {
  deck_id: string;
  player_id: string;
  power: number;
}

export type PowerComponentKey = 'combos' | 'fast_mana' | 'tutors' | 'interaction' | 'free_interaction' | 'draw_engines' | 'ramp';

export interface PowerComponent {
  key: PowerComponentKey | string;
  count: number;
  /** Empty when the list is hidden from this viewer */
  cards: string[];
  /** Combos only: the chance a combo is online by turn 6 in a goldfish (natural draws and tutors), 0 to 1 */
  combo_odds?: number | null;
}

export interface PowerSaltItem {
  kind: 'combo' | 'card';
  cards: string[];
  /** 0 to 4 */
  salt: number;
}

export interface PowerSaltDot {
  deck_id: string;
  player_id: string;
  salt: number;
}

export interface PowerSalt {
  top: number;
  items: PowerSaltItem[];
  /** The Salt Sum: every played card's EDHREC salt times its copies; null with card salt off */
  total: number | null;
  /** Saltiest first among the pod's lists; null outside the pod */
  rank: number | null;
  ranked_of: number;
  /** Every list in the pod, for the strip */
  pod: PowerSaltDot[];
}

/** Whether the list can cast its spells, by Frank Karsten's numbers for 99-card decks */
export interface PowerManaBase {
  /** 0 to 10, one decimal */
  score: number;
  /** Lands, a spell/land MDFC counting 0.38 */
  lands: number;
  /** Karsten's land count for the list's curve and its cheap card draw and ramp */
  recommended_lands: number;
  /** Share of the lands that enter untapped, 0 to 1 */
  untapped: number;
  /** Average share of the coloured sources its spells want, 0 to 1 */
  sources: number;
}

export interface PowerOpponent {
  deck_id: string;
  deck_name: string;
  player_name: string;
  commander_image_url: string | null;
  games: number;
  wins: number;
  their_wins: number;
  /** Each game against this deck, oldest first: `win` this deck won, `loss` that deck won, `other` a third deck did */
  results: PowerMeeting[];
}

export type PowerMeeting = 'win' | 'loss' | 'other';

export interface PowerHistoryGame {
  /** YYYY-MM-DD */
  date: string;
  /** The composite power after this game, as `power` shows it */
  power: number;
  won: boolean;
}

/** The composite power game by game */
export interface PowerHistory {
  /** Where it started: the list score, or the pod's average list without one */
  start: number;
  /** Oldest first; the last one's power is the deck's power */
  games: PowerHistoryGame[];
}

/** Recent Commander precons (2023 on), scored the same way as a list */
export interface PowerPrecons {
  median: number;
  /** 10th percentile of the precons' list scores */
  low: number;
  /** 90th percentile */
  high: number;
  /** Every precon's list score, lowest first */
  scores: number[];
  /** Percent of precons the list scores above, a tie counting half; null with no list */
  beats: number | null;
  /** The precons' median per Construction row; `curve` is the average mana value, `synergy` a fraction, `mana_base` 0 to 10 */
  counts: Record<string, number>;
}

/** Where a recent precon's list scores, for the rankings */
export interface PowerPreconMark {
  median: number;
  low: number;
  high: number;
}

/** `GET /power/decks/{id}`: always all-time */
export type PowerPerformance = 'over' | 'under' | 'even';

export interface DeckPower {
  /** 1 to 10, one decimal; null with no list and no games */
  power: number | null;
  /** The list score; null with no list */
  list: number | null;
  /** Power from results alone; null with no games */
  results: number | null;
  games: number;
  wins: number;
  /** What an average deck would have won at the same tables, in the same pilot's hands; null with no games */
  expected_wins: number | null;
  /** Win rate above an average deck at the same tables, as a fraction (0.08); null with no games */
  vs_meta: number | null;
  /** Over or under the meta by more than a standard deviation of luck, or even; null with no games */
  performance: PowerPerformance | null;
  /** Place among the pod's decks; null when not ranked */
  rank: number | null;
  ranked_of: number;
  pod: PowerDot[];
  card_count: number | null;
  /** Of the spells, lands and the commander left out; null with no list */
  average_mana_value: number | null;
  components: PowerComponent[];
  /** EDHREC synergy of the spells with the commander, as a fraction (0.12 is +12%); null when absent */
  synergy: number | null;
  /** Null with no list */
  mana_base: PowerManaBase | null;
  salt: PowerSalt | null;
  opponents: PowerOpponent[];
  cards_hidden: boolean;
  /** Null when the server has no precon baseline */
  precons: PowerPrecons | null;
  /** Null with no games */
  history: PowerHistory | null;
  /** The owner's skill in power points, one decimal; null without a rated game in the pod */
  pilot: number | null;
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
  /** The rules bracket of its list; null without one */
  bracket: number | null;
  /** Power now minus before the pod's last game night, one decimal; null when it held or the deck is new */
  move: number | null;
}

/** `GET /power/rankings?season=all|current`: power, highest first */
export interface PowerRankings {
  current_season: PowerSeason | null;
  decks: PowerRankedDeck[];
  precons: PowerPreconMark | null;
}
