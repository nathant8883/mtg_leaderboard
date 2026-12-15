/**
 * Linked decklists (Moxfield / ManaBox / Archidekt): the responses of the
 * `/decks/{id}/decklist` routes. The backend declares no response models for
 * them, so these are written by hand and shared by web and native.
 */

export type DecklistSource = 'moxfield' | 'manabox' | 'archidekt';
export type DecklistVisibility = 'shown' | 'hidden';

/** One card line. `board` is commander, mainboard, sideboard, maybeboard, companion, signature_spell, ... */
export interface DecklistCard {
  name: string;
  /** Normalised name: accents folded, lower case, " // " between faces */
  name_key: string;
  quantity: number;
  board: string;
  /** The printing */
  scryfall_id?: string | null;
  /** The card, across printings */
  oracle_id?: string | null;
  set_code?: string | null;
  collector_number?: string | null;
  foil: boolean;
  type_line?: string | null;
  mana_value?: number | null;
  color_identity: string[];
  /** "{2}{U}{U}"; both faces of a double-faced card: "{1}{G} // {3}{G}{G}" */
  mana_cost?: string | null;
  colors?: string[];
  /** W U B R G C */
  produced_mana?: string[];
  game_changer?: boolean;
  keywords?: string[];
  /** Both faces joined with "\n//\n" */
  oracle_text?: string | null;
  layout?: string | null;
}

/** A curve column's colour: one of the five, M for several, C for none */
export type ManaKey = 'W' | 'U' | 'B' | 'R' | 'G' | 'M' | 'C';

/** `GET /decks/{id}/decklist/stats`: commander and main deck only */
export interface DeckStats {
  card_count: number;
  /** Mana values 0-7, the last standing for 7 and up; lands and commanders left out */
  curve: ({ mana_value: number } & Record<ManaKey, number>)[];
  average_mana_value: number;
  total_mana_value: number;
  nonland_count: number;
  pips: Record<'W' | 'U' | 'B' | 'R' | 'G' | 'C' | 'generic', number>;
  production: Record<'W' | 'U' | 'B' | 'R' | 'G' | 'C', number>;
  producer_count: number;
  /** Creature, Planeswalker, Battle, Instant, Sorcery, Artifact, Enchantment, Land */
  types: Record<string, number>;
}

export interface DeckCombo {
  cards: string[];
  two_card: boolean;
  results: string[];
  /** Commander Spellbook's speed, 1 to 5 (estimates since rules v3) */
  speed?: number | null;
  /** Combo salt, 0 to 4 */
  salt?: number | null;
  salt_votes?: number;
  lock?: boolean;
  mana_value_needed?: number | null;
  /** Spellbook's bracket tag for the combo: E, C, O, P, S, R */
  bracket_tag?: string | null;
}

export type BracketCardKey = 'game_changers' | 'fast_mana_game_changers' | 'extra_turns' | 'mass_land_denial' | 'tutors' | 'combos';

/** `GET /decks/{id}/decklist/bracket` */
export interface DeckBracket {
  bracket: number;
  reasons: string[];
  game_changers: string[];
  /** The Game Changers in the Permanent Fast Mana group (also in `game_changers`); absent from older estimates */
  fast_mana_game_changers?: string[];
  extra_turns: string[];
  mass_land_denial: string[];
  tutors: string[];
  combos: DeckCombo[];
  counts: Record<BracketCardKey, number>;
  /** The list is hidden from this viewer: the card lists are empty, the counts are not */
  cards_hidden: boolean;
  /** Whether Commander Spellbook answered (combos are only known when it did) */
  spellbook: boolean;
  /** Version of the bracket rules the estimate was made with */
  rules?: number;
  source: DecklistSource;
  /** The bracket the owner set on the source */
  source_bracket?: number | null;
  /** The source's own computed bracket */
  source_auto_bracket?: number | null;
}

export interface DecklistChange {
  name: string;
  board: string;
  quantity: number;
}

/** `GET /decks/{id}/decklist` */
export interface Decklist {
  deck_id: string;
  source: DecklistSource;
  url: string;
  source_name?: string | null;
  visibility: DecklistVisibility;
  version: number;
  card_count: number;
  /** Every board, maybe and side boards included: playedCards() keeps what is played */
  cards: DecklistCard[];
  linked_at: string;
  last_checked_at: string;
  last_changed_at: string;
  is_owner: boolean;
  /** Owner only */
  next_check_at?: string;
  /** Owner only */
  last_error?: string | null;
  /** Owner only */
  last_error_at?: string | null;
}

/** One entry of `GET /decks/{id}/decklist/versions`, newest first */
export interface DecklistVersion {
  number: number;
  created_at: string;
  source: DecklistSource;
  url: string;
  card_count: number;
  added: DecklistChange[];
  removed: DecklistChange[];
}

/** `GET /decks/{id}/decklist/versions/{number}`: the entry with the full list as it was */
export interface DecklistVersionDetail extends DecklistVersion {
  cards: DecklistCard[];
}
