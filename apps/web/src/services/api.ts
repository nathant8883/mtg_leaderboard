import axios from 'axios';
import type { AxiosError, InternalAxiosRequestConfig } from 'axios';
import { authService } from './auth';
import { dataChanged } from './queryCache';
import { accessTokenExpired } from '@podpal/core';
import type { CreateMatchRequest, DeckPower, GameSave, Match, MatchPlayer, PlayerStyle, PowerRankings, RecordedGame, SeasonAwardType, SeasonBadgeRef } from '@podpal/core';

export type { CreateMatchRequest, Match, MatchPlayer, SeasonAwardType, SeasonBadgeRef };

const api = axios.create({
  baseURL: '/api',
  headers: {
    'Content-Type': 'application/json',
  },
});

// Add JWT token to all requests, renewed first when it has expired (offline, the old one goes)
api.interceptors.request.use(
  async (config) => {
    let token = authService.getToken();
    if (token && accessTokenExpired(token)) {
      try {
        token = await authService.refreshAccessToken();
      } catch {
        // No connection: the request goes with what we have
      }
    }
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Access tokens are short-lived: on 401, refresh once and retry the request
api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const original = error.config as (InternalAxiosRequestConfig & { _retried?: boolean }) | undefined;
    if (error.response?.status !== 401 || !original || original._retried) {
      return Promise.reject(error);
    }
    original._retried = true;
    let token: string | null;
    try {
      token = await authService.refreshAccessToken();
    } catch {
      return Promise.reject(error);
    }
    if (!token) {
      return Promise.reject(error);
    }
    original.headers.Authorization = `Bearer ${token}`;
    return api(original);
  }
);

// Writes that change nothing the app keeps: the live tracker's autosave, push targets, and the
// pod switch (PodContext moves the cache over itself)
const KEEPS_NOTHING = [/\/game-state\/?$/, /^\/?push\//, /^\/?auth\/switch-pod/];

// Anything saved to the server: what the app keeps is stale and screens on view ask again
api.interceptors.response.use((response) => {
  const method = (response.config.method ?? 'get').toLowerCase();
  const url = response.config.url ?? '';
  if (method !== 'get' && method !== 'head' && !KEEPS_NOTHING.some((pattern) => pattern.test(url))) dataChanged();
  return response;
});

// Player Types
export interface Player {
  id?: string;
  name: string;
  avatar?: string;
  deck_ids?: string[];
  email?: string;
  google_id?: string;
  picture?: string;
  custom_avatar?: string;
  kill_messages?: string[];  // Custom messages displayed when this player eliminates someone (max 5, 50 chars each)
  dice?: string | null;  // The die they roll for first player; none is Standard
  pod_ids?: string[];
  current_pod_id?: string;
  is_superuser?: boolean;
  is_guest?: boolean;
  created_at?: string;
}

// Player API Functions
export const playerApi = {
  getAll: async (): Promise<Player[]> => {
    const response = await api.get('/players/');
    return response.data;
  },

  getById: async (id: string): Promise<Player> => {
    const response = await api.get(`/players/${id}`);
    return response.data;
  },

  getDetail: async (id: string, season?: SeasonParam): Promise<PlayerDetail> => {
    const response = await api.get(`/players/${id}/detail`, { params: season !== undefined ? { season } : undefined });
    return response.data;
  },

  search: async (query: string): Promise<Player[]> => {
    if (!query || query.trim().length === 0) {
      return [];
    }
    const response = await api.get('/players/search', {
      params: { q: query }
    });
    return response.data;
  },

  create: async (player: Omit<Player, 'id' | 'created_at'>): Promise<Player> => {
    const response = await api.post('/players/', player);
    return response.data;
  },

  update: async (id: string, player: Partial<Player>): Promise<Player> => {
    const response = await api.put(`/players/${id}`, player);
    return response.data;
  },

  delete: async (id: string): Promise<void> => {
    await api.delete(`/players/${id}`);
  },

  createGuest: async (name: string): Promise<Player> => {
    const response = await api.post('/players/guest', null, {
      params: { name }
    });
    return response.data;
  },

  /** Pick the die the signed-in player rolls for first player */
  setDice: async (dice: string): Promise<{ dice: string }> => {
    const response = await api.put('/auth/dice', { dice });
    return response.data;
  },

  updateProfile: async (name: string, customAvatar: string | null, killMessages?: string[]): Promise<Player> => {
    const response = await api.put('/auth/profile', {
      name,
      custom_avatar: customAvatar,
      kill_messages: killMessages
    });
    return response.data;
  },

  getEventPlacements: async (playerId: string, podId?: string): Promise<EventPlacement[]> => {
    const response = await api.get(`/players/${playerId}/event-placements`, {
      params: podId ? { pod_id: podId } : undefined
    });
    return response.data;
  },
};

// Deck Types
export interface Deck {
  id?: string;
  name: string;
  player_id: string;
  commander: string;
  commander_image_url?: string;
  colors: string[];
  disabled?: boolean;
  is_quick_deck?: boolean;
  created_by_player_id?: string;
  dice?: string | null;
  created_at?: string;
}

// Pending Quick Deck (with resolved creator name)
export interface PendingQuickDeck extends Deck {
  is_quick_deck: true;
  created_by_player_id: string;
  created_by_player_name: string;
}

// Scryfall Commander Types
export interface CommanderCard {
  name: string;
  image_small?: string;
  image_normal?: string;
  image_art_crop?: string;
  color_identity: string[];
  type_line: string;
  mana_cost: string;
}

// Commander Printing/Art Version Type
export interface CommanderPrinting {
  name: string;
  set_name: string;
  set_code: string;
  collector_number: string;
  illustration_id: string | null;
  image_small?: string;
  image_normal?: string;
  image_art_crop?: string;
}

// Match types (Match, MatchPlayer, CreateMatchRequest) live in @podpal/core

// Event Types
export interface EventPlayer {
  player_id: string;
  player_name: string;
  avatar?: string;
}

export interface PlayerDeckInfo {
  deck_name: string;
  commander_image_url: string;
  colors: string[];
}

export interface LivePlayerState {
  player_id: string;
  life: number;
  eliminated: boolean;
  eliminated_by_player_id?: string;
  elimination_type?: 'kill' | 'scoop';
}

export interface LiveGameState {
  elapsed_seconds: number;
  player_states: Record<string, LivePlayerState>;
  updated_at: string;
}

export interface PodAssignment {
  pod_index: number;
  player_ids: string[];
  match_id?: string;
  match_status: 'pending' | 'in_progress' | 'completed';
  player_decks: Record<string, PlayerDeckInfo>;
  live_game_state?: LiveGameState | null;
}

export interface RoundResult {
  player_id: string;
  placement_points: number;
  kill_points: number;
  alt_win_points: number;
  scoop_penalty: number;
  total: number;
}

export interface EventRound {
  round_number: number;
  pods: PodAssignment[];
  results: RoundResult[];
  status: 'pending' | 'in_progress' | 'completed';
}

export interface StandingsEntry {
  player_id: string;
  player_name: string;
  total_points: number;
  wins: number;
  kills: number;
  round_points: number[];
}

export interface DraftSet {
  code: string;
  name: string;
  icon_svg_uri: string;
}

export interface DraftDeck {
  player_id: string;
  name: string;
  colors: string[];
  commander?: string;
  commander_image_url?: string;
}

export interface TournamentEvent {
  id: string;
  name: string;
  event_type: string;
  pod_id: string;
  creator_id: string;
  custom_image?: string;
  player_count: number;
  round_count: number;
  players: EventPlayer[];
  status: 'setup' | 'active' | 'completed' | 'cancelled';
  current_round: number;
  rounds: EventRound[];
  standings: StandingsEntry[];
  game_mode?: 'commander' | 'limited';
  sets: DraftSet[];
  draft_decks: DraftDeck[];
  event_date: string;
  created_at: string;
  completed_at?: string;
}

export interface BusyPlayersResponse {
  busy_player_ids: string[];
  busy_player_events: Record<string, string>;
  organizer_active_event: {
    event_id: string;
    event_name: string;
    status: string;
  } | null;
}

export interface CreateEventRequest {
  name: string;
  pod_id: string;
  player_ids: string[];
  round_count: number;
  event_date?: string;
  custom_image?: string;
  event_type?: 'tournament' | 'draft';
  game_mode?: 'commander' | 'limited';
  set_codes?: string[];
}

// Season Types
/** `?season=` value: the current season, all time, or a season number */
export type SeasonParam = 'current' | 'all' | number;

export interface Season {
  number: number;
  label: string;          // "Season 1"
  quarter_label: string;  // "Q4 2026"
  start: string;
  end: string;            // inclusive
  is_current: boolean;
  is_complete: boolean;
  days_remaining: number;
  finalized?: boolean;
}

export interface SeasonsResponse {
  current: Season | null;
  seasons: Season[];  // newest first
  today: string;
}

export interface SeasonAward extends SeasonBadgeRef {
  id: string;
  pod_id: string;
  pod_name?: string | null;
  player_id: string;
  player_name: string;
  player_picture?: string | null;
  player_custom_avatar?: string | null;
  deck_id?: string | null;
  deck_name?: string | null;
  commander?: string | null;
  commander_image_url?: string | null;
  colors: string[];
  stats: {
    games_played?: number;
    wins?: number;
    losses?: number;
    win_rate?: number;
    elo?: number | null;
    peak_elo?: number | null;
  };
  awarded_at: string;
}

export interface HallOfFameSeason {
  season: Season;
  awards: SeasonAward[];
}

export interface SeasonRecap {
  season: Season;
  pod_id: string;
  pod_name: string | null;
  games_played: number;
  wins: number;
  losses: number;
  win_rate: number;
  rank: number | null;        // null = unranked (fewer than 4 games)
  ranked_count: number;
  games_needed: number;
  elo: number | null;
  peak_elo: number | null;
  top_deck: {
    deck_id: string;
    deck_name: string;
    commander: string | null;
    commander_image_url: string | null;
    colors: string[];
    games_played: number;
    wins: number;
  } | null;
  awards: SeasonAward[];
  champion: {
    player_id: string;
    player_name: string;
    picture?: string | null;
    custom_avatar?: string | null;
    elo?: number | null;
  } | null;
  total_games: number;
}

export interface SeasonStandings {
  season: Season;
  total_games: number;
  players: PlayerLeaderboardEntry[];
  decks: DeckLeaderboardEntry[];
}

// Leaderboard Types
export interface PlayerLeaderboardEntry {
  player_id: string;
  player_name: string;
  avatar?: string;
  picture?: string;
  custom_avatar?: string;
  games_played: number;
  wins: number;
  losses: number;
  win_rate: number;
  deck_count: number;
  ranked: boolean;
  // Elo analytics (season Elo when scoped to a season)
  elo?: number;
  elo_change?: number;
  season_badges?: SeasonBadgeRef[];
}

export interface DeckLeaderboardEntry {
  deck_id: string;
  deck_name: string;
  commander: string;
  commander_image_url?: string;
  colors: string[];
  player_id: string;
  player_name: string;
  player_picture?: string;
  player_custom_avatar?: string;
  games_played: number;
  wins: number;
  losses: number;
  win_rate: number;
  ranked: boolean;
  season_badges?: SeasonBadgeRef[];
}

export interface DashboardStats {
  total_games: number;
  total_players: number;
  total_decks: number;
  avg_pod_size: number;
  current_leader: PlayerLeaderboardEntry | null;
  last_game_date: string | null;
  most_games_player: {
    player_name: string;
    player_picture?: string;
    player_custom_avatar?: string;
    games_played: number;
  } | null;
  most_played_deck: {
    deck_name: string;
    commander_image_url?: string;
    player_name: string;
    player_picture?: string;
    player_custom_avatar?: string;
    games_played: number;
  } | null;
  most_popular_color: {
    color: string;
    percentage: number;
  } | null;
  most_popular_identity: {
    colors: string[];
    name: string;
    count: number;
    percentage: number;
  } | null;
  // Analytics
  elo_leader?: {
    player_id: string;
    player_name: string;
    picture?: string;
    custom_avatar?: string;
    elo: number;
    games_rated: number;
  } | null;
  rising_star?: {
    player: {
      player_id: string;
      player_name: string;
      picture?: string;
      custom_avatar?: string;
    };
    elo_gain: number;
    current_elo: number;
  } | null;
  pod_balance?: {
    score: number;
    status: 'Healthy' | 'Uneven' | 'Dominated';
    games_analyzed: number;
    unique_winners: number;
  } | null;
}

export interface PlayerDeckStats {
  deck_id: string;
  deck_name: string;
  commander: string;
  commander_image_url?: string;
  colors: string[];
  disabled?: boolean;
  season_badges?: SeasonBadgeRef[];
  games_played: number;
  wins: number;
  losses: number;
  win_rate: number;
  has_decklist?: boolean;
  has_deck_stats?: boolean;
}

export interface PlayerDetail {
  player_id: string;
  player_name: string;
  avatar?: string;
  picture?: string;
  custom_avatar?: string;
  rank: number | null;
  total_games: number;
  wins: number;
  losses: number;
  win_rate: number;
  active_decks: number;
  member_since: string;
  favorite_single_color: string | null;
  favorite_color_combo: string[] | null;
  decks: PlayerDeckStats[];
  season?: Season | null;
  season_elo?: number | null;
  season_peak_elo?: number | null;
}

// Event Placement Types
export interface EventPlacement {
  event_id: string;
  event_name: string;
  event_type: string;
  event_date: string | null;
  placement: number;
  total_points: number;
  custom_image: string | null;
  set_icon_svg_uri: string | null;
}

// Analytics Types
export interface KingmakerRelationship {
  player_id: string;
  player_name: string;
  picture?: string;
  custom_avatar?: string;
  win_rate_with: number;
  win_rate_without: number;
  lift_percentage: number;
  games_together: number;
}

export interface KingmakerData {
  kingmaker_for: KingmakerRelationship[];
  analyzed_games: number;
}

// Deck Match Counts - maps deck_id to number of matches played
/** A player as the admin screens list them: my pods' members and guests */
export interface AdminPlayer extends Player {
  is_guest: boolean;
  /** Which of my pods they are in (a guest: have played in) */
  pod_ids: string[];
  /** Whether I may change their name and photo */
  can_edit: boolean;
}

/** A deck as the admin screens list them */
export interface AdminDeck extends Deck {
  /** Whether I may change it */
  can_edit: boolean;
}

/** What the admin screens read: a superuser's every pod, or the pods I am an admin of */
export const adminApi = {
  pods: async (): Promise<Pod[]> => (await api.get('/admin/pods')).data,
  players: async (): Promise<AdminPlayer[]> => (await api.get('/admin/players')).data,
  decks: async (): Promise<AdminDeck[]> => (await api.get('/admin/decks')).data,
  /** All-time games of each deck and player and games and seasons of each pod */
  totals: async (): Promise<AdminTotals> => (await api.get('/admin/totals')).data,
};

export interface AdminTotals {
  decks: Record<string, { games: number; wins: number }>;
  players: Record<string, number>;
  /** `players` is each player's games in that pod alone */
  pods: Record<string, { games: number; seasons: number; players: Record<string, number> }>;
}

export type DeckMatchCounts = Record<string, number>;

// Deck API Functions
export const deckApi = {
  /** The current pod's decks; with `includeRetired`, the retired ones too. */
  getAll: async (includeRetired = false): Promise<Deck[]> => {
    const response = await api.get('/decks/', { params: includeRetired ? { include_retired: true } : undefined });
    return response.data;
  },

  getMatchCounts: async (): Promise<DeckMatchCounts> => {
    const response = await api.get('/decks/match-counts');
    return response.data;
  },

  getById: async (id: string): Promise<Deck> => {
    const response = await api.get(`/decks/${id}`);
    return response.data;
  },

  create: async (deck: Omit<Deck, 'id' | 'created_at'>): Promise<Deck> => {
    const response = await api.post('/decks/', deck);
    return response.data;
  },

  createQuick: async (targetPlayerId: string, name: string, commander: string): Promise<Deck> => {
    const response = await api.post('/decks/quick', {
      target_player_id: targetPlayerId,
      name,
      commander
    });
    return response.data;
  },

  getPending: async (): Promise<PendingQuickDeck[]> => {
    const response = await api.get('/decks/pending');
    return response.data;
  },

  accept: async (deckId: string): Promise<Deck> => {
    const response = await api.post(`/decks/${deckId}/accept`);
    return response.data;
  },

  update: async (id: string, deck: Partial<Deck>): Promise<Deck> => {
    const response = await api.put(`/decks/${id}`, deck);
    return response.data;
  },

  /** Give a deck its own die for first player, or null to roll its player's */
  setDice: async (id: string, dice: string | null): Promise<Deck> => {
    const response = await api.put(`/decks/${id}/dice`, { dice });
    return response.data;
  },

  delete: async (id: string): Promise<void> => {
    await api.delete(`/decks/${id}`);
  },
};

// Linked decklists (Moxfield / ManaBox / Archidekt)
export interface DecklistCard {
  name: string;
  name_key: string;
  quantity: number;
  board: string;
  scryfall_id?: string | null;
  oracle_id?: string | null;
  set_code?: string | null;
  collector_number?: string | null;
  foil: boolean;
  type_line?: string | null;
  mana_value?: number | null;
  color_identity: string[];
  mana_cost?: string | null;
  colors?: string[];
  produced_mana?: string[];
  game_changer?: boolean;
  keywords?: string[];
  oracle_text?: string | null;
  layout?: string | null;
}

export type ManaKey = 'W' | 'U' | 'B' | 'R' | 'G' | 'M' | 'C';

export interface DeckStats {
  card_count: number;
  curve: ({ mana_value: number } & Record<ManaKey, number>)[];
  average_mana_value: number;
  total_mana_value: number;
  nonland_count: number;
  pips: Record<'W' | 'U' | 'B' | 'R' | 'G' | 'C' | 'generic', number>;
  production: Record<'W' | 'U' | 'B' | 'R' | 'G' | 'C', number>;
  producer_count: number;
  types: Record<string, number>;
}

export interface DeckCombo {
  cards: string[];
  two_card: boolean;
  results: string[];
}

export type BracketCardKey = 'game_changers' | 'fast_mana_game_changers' | 'extra_turns' | 'mass_land_denial' | 'tutors' | 'combos';

export interface DeckBracket {
  bracket: number;
  reasons: string[];
  game_changers: string[];
  extra_turns: string[];
  mass_land_denial: string[];
  tutors: string[];
  combos: DeckCombo[];
  counts: Record<BracketCardKey, number>;
  cards_hidden: boolean;
  spellbook: boolean;
  source: 'moxfield' | 'manabox' | 'archidekt';
  source_bracket?: number | null;
  source_auto_bracket?: number | null;
}

export interface DecklistChange {
  name: string;
  board: string;
  quantity: number;
}

export interface Decklist {
  deck_id: string;
  source: 'moxfield' | 'manabox' | 'archidekt';
  url: string;
  source_name?: string | null;
  visibility: 'shown' | 'hidden';
  version: number;
  card_count: number;
  cards: DecklistCard[];
  linked_at: string;
  last_checked_at: string;
  last_changed_at: string;
  is_owner: boolean;
  next_check_at?: string;
  last_error?: string | null;
  last_error_at?: string | null;
}

export interface DecklistVersion {
  number: number;
  created_at: string;
  source: 'moxfield' | 'manabox' | 'archidekt';
  url: string;
  card_count: number;
  added: DecklistChange[];
  removed: DecklistChange[];
}

export const decklistApi = {
  get: async (deckId: string): Promise<Decklist | null> => {
    try {
      const response = await api.get(`/decks/${deckId}/decklist`);
      return response.data;
    } catch (err) {
      if (axios.isAxiosError(err) && err.response?.status === 404) return null;
      throw err;
    }
  },

  link: async (deckId: string, url: string): Promise<Decklist> => {
    const response = await api.put(`/decks/${deckId}/decklist`, { url });
    return response.data;
  },

  setVisibility: async (deckId: string, visibility: 'shown' | 'hidden'): Promise<Decklist> => {
    const response = await api.patch(`/decks/${deckId}/decklist`, { visibility });
    return response.data;
  },

  refresh: async (deckId: string): Promise<Decklist> => {
    const response = await api.post(`/decks/${deckId}/decklist/refresh`);
    return response.data;
  },

  unlink: async (deckId: string): Promise<void> => {
    await api.delete(`/decks/${deckId}/decklist`);
  },

  stats: async (deckId: string): Promise<DeckStats | null> => {
    try {
      const response = await api.get(`/decks/${deckId}/decklist/stats`);
      return response.data;
    } catch (err) {
      if (axios.isAxiosError(err) && err.response?.status === 404) return null;
      throw err;
    }
  },

  bracket: async (deckId: string): Promise<DeckBracket> => {
    const response = await api.get(`/decks/${deckId}/decklist/bracket`);
    return response.data;
  },

  versions: async (deckId: string): Promise<DecklistVersion[]> => {
    const response = await api.get(`/decks/${deckId}/decklist/versions`);
    return response.data;
  },
};

// Deck power: the Power tab and the pod's power rankings
export const powerApi = {
  /** A player's style from their listed decks, and the pod's spread. */
  style: async (playerId: string): Promise<PlayerStyle> => {
    const response = await api.get(`/power/style/${playerId}`);
    return response.data;
  },
  deck: async (deckId: string): Promise<DeckPower> => {
    const response = await api.get(`/power/decks/${deckId}`);
    return response.data;
  },

  rankings: async (season: SeasonParam): Promise<PowerRankings> => {
    const response = await api.get('/power/rankings', { params: { season } });
    return response.data;
  },
};

/** Everyone: what the whole of PodPal plays, as `everyone*` in `@podpal/core` reads it. */
export interface EveryoneResponse {
  average_minutes: number | null;
  first_seat_win_rate: number | null;
  average_table: number | null;
  commanders: { name: string; image_url: string | null; colors: string[]; win_rate: number }[];
  colors: { color: string; win_rate: number | null; share: number }[];
  brackets: { bracket: number; share: number }[];
}

export const everyoneApi = {
  get: async (): Promise<EveryoneResponse> => {
    const response = await api.get('/everyone/');
    return response.data;
  },
};

// Scryfall API Functions
export const scryfallApi = {
  searchCommanders: async (query: string): Promise<CommanderCard[]> => {
    if (!query || query.length < 2) {
      return [];
    }

    const response = await api.get('/scryfall/commanders/search', {
      params: { q: query, limit: 20 }
    });
    return response.data.results || [];
  },

  getCommanderDetails: async (name: string): Promise<CommanderCard | null> => {
    try {
      const response = await api.get(`/scryfall/commanders/${encodeURIComponent(name)}`);
      return response.data;
    } catch {
      return null;
    }
  },

  getCommanderPrintings: async (name: string): Promise<CommanderPrinting[]> => {
    try {
      const response = await api.get(`/scryfall/commanders/${encodeURIComponent(name)}/printings`);
      return response.data.printings || [];
    } catch (error) {
      console.error('Error fetching commander printings:', error);
      return [];
    }
  },
};

// Match API Functions
export const matchApi = {
  getRecent: async (limit: number = 10): Promise<Match[]> => {
    const response = await api.get(`/matches/recent?limit=${limit}`);
    return response.data;
  },

  getAll: async (limit: number = 50, skip: number = 0): Promise<Match[]> => {
    const response = await api.get(`/matches/?limit=${limit}&skip=${skip}`);
    return response.data;
  },

  /** A pod's games, newest first: for one of its members, or a superuser. */
  getByPod: async (podId: string, limit: number = 50, skip: number = 0): Promise<Match[]> => {
    const response = await api.get('/matches/', { params: { pod_id: podId, limit, skip } });
    return response.data;
  },

  getById: async (id: string): Promise<Match> => {
    const response = await api.get(`/matches/${id}`);
    return response.data;
  },

  /** A new game: the tracker's request, or the whole story from the admin's edit-game screen. */
  create: async (match: CreateMatchRequest | GameSave): Promise<Match> => {
    const response = await api.post('/matches/', match);
    return response.data;
  },

  /** Changes a game; `GameSave` (the admin's edit-game screen) carries the whole story and its pod. */
  update: async (id: string, match: Partial<CreateMatchRequest> | GameSave): Promise<Match> => {
    const response = await api.put(`/matches/${id}`, match);
    return response.data;
  },

  delete: async (id: string): Promise<void> => {
    await api.delete(`/matches/${id}`);
  },
};

/** Query params for season-scoped endpoints (omitted season = server default, the current season) */
const seasonParams = (season?: SeasonParam, extra?: Record<string, string | undefined>) => {
  const params: Record<string, string | number> = {};
  if (season !== undefined) params.season = season;
  for (const [k, v] of Object.entries(extra ?? {})) if (v) params[k] = v;
  return Object.keys(params).length ? params : undefined;
};

// Leaderboard API Functions
export const leaderboardApi = {
  getPlayerLeaderboard: async (season?: SeasonParam): Promise<PlayerLeaderboardEntry[]> => {
    const response = await api.get('/leaderboard/players', { params: seasonParams(season) });
    return response.data;
  },

  getDeckLeaderboard: async (season?: SeasonParam): Promise<DeckLeaderboardEntry[]> => {
    const response = await api.get('/leaderboard/decks', { params: seasonParams(season) });
    return response.data;
  },

  getStats: async (season?: SeasonParam): Promise<DashboardStats> => {
    const response = await api.get('/leaderboard/stats', { params: seasonParams(season) });
    return response.data;
  },
};

// Season API Functions
export const seasonApi = {
  list: async (): Promise<SeasonsResponse> => {
    const response = await api.get('/seasons/');
    return response.data;
  },

  getAwards: async (filter: { player_id?: string; deck_id?: string; pod_id?: string }): Promise<SeasonAward[]> => {
    const response = await api.get('/seasons/awards/', { params: filter });
    return response.data;
  },

  getHallOfFame: async (): Promise<HallOfFameSeason[]> => {
    const response = await api.get('/seasons/hall-of-fame/');
    return response.data;
  },

  getStandings: async (seasonNumber: number, limit = 3): Promise<SeasonStandings> => {
    const response = await api.get(`/seasons/${seasonNumber}/standings/`, { params: { limit } });
    return response.data;
  },

  /** Recap to pop up after a season ends (null if none or already dismissed) */
  getPendingRecap: async (): Promise<SeasonRecap | null> => {
    const response = await api.get('/seasons/recap/pending/');
    return response.data;
  },

  getRecap: async (seasonNumber: number): Promise<SeasonRecap> => {
    const response = await api.get(`/seasons/${seasonNumber}/recap/`);
    return response.data;
  },

  markRecapSeen: async (seasonNumber: number): Promise<void> => {
    await api.post(`/seasons/${seasonNumber}/recap/seen/`);
  },
};

// Analytics API Functions
export const analyticsApi = {
  getKingmaker: async (playerId: string): Promise<KingmakerData> => {
    const response = await api.get(`/analytics/players/${playerId}/kingmaker`);
    return response.data;
  },

  getPodBalance: async (): Promise<DashboardStats['pod_balance']> => {
    const response = await api.get('/analytics/pod-balance');
    return response.data;
  },

  getRisingStar: async (): Promise<DashboardStats['rising_star']> => {
    const response = await api.get('/analytics/rising-star');
    return response.data;
  },

  getEloLeader: async (): Promise<DashboardStats['elo_leader']> => {
    const response = await api.get('/analytics/elo/leader');
    return response.data;
  },
};

// Pod Types
export interface Pod {
  id?: string;
  name: string;
  description?: string;
  custom_image?: string;
  creator_id: string;
  admin_ids: string[];
  member_ids: string[];
  member_count?: number;
  is_admin?: boolean;
  is_creator?: boolean;
  plus?: boolean;
  created_at?: string;
}

export interface PodInvite {
  id?: string;
  pod_id: string;
  pod_name?: string;
  pod_description?: string;
  inviter_id: string;
  inviter_name?: string;
  invitee_email?: string;
  invitee_player_id?: string;
  status: 'pending' | 'accepted' | 'declined';
  created_at?: string;
  responded_at?: string;
}

export interface PodMember {
  player_id: string;
  player_name: string;
  avatar?: string;
  picture?: string;
  custom_avatar?: string;
  is_creator: boolean;
  is_admin: boolean;
  is_superuser: boolean;
}

/** A pod's invite code, such as "KTR-492". */
export interface PodInviteCode {
  invite_code: string;
}

/** What joining with a code answers. */
export interface JoinPodResponse {
  message: string;
  pod_id: string;
  pod_name: string;
}

// Pod API Functions
export const podApi = {
  getAll: async (): Promise<Pod[]> => {
    const response = await api.get('/pods/');
    return response.data;
  },

  /** With its all-time games and the seasons they were played in. */
  getById: async (id: string): Promise<Pod & { games: number; seasons: number }> => {
    const response = await api.get(`/pods/${id}`);
    return response.data;
  },

  create: async (name: string, description?: string): Promise<Pod> => {
    const response = await api.post('/pods/', null, {
      params: { name, description }
    });
    return response.data;
  },

  update: async (id: string, name?: string, description?: string, custom_image?: string, plus?: boolean): Promise<Pod> => {
    const response = await api.put(`/pods/${id}`, { name, description, custom_image, plus });
    return response.data;
  },

  delete: async (id: string): Promise<void> => {
    await api.delete(`/pods/${id}`);
  },

  leave: async (id: string): Promise<{ message: string }> => {
    const response = await api.post(`/pods/${id}/leave`);
    return response.data;
  },

  getMembers: async (id: string): Promise<PodMember[]> => {
    const response = await api.get(`/pods/${id}/members`);
    return response.data;
  },

  removeMember: async (podId: string, playerId: string): Promise<{ message: string }> => {
    const response = await api.delete(`/pods/${podId}/members/${playerId}`);
    return response.data;
  },

  promoteToAdmin: async (podId: string, playerId: string): Promise<{ message: string }> => {
    const response = await api.post(`/pods/${podId}/members/${playerId}/promote`);
    return response.data;
  },

  demoteFromAdmin: async (podId: string, playerId: string): Promise<{ message: string }> => {
    const response = await api.post(`/pods/${podId}/members/${playerId}/demote`);
    return response.data;
  },

  invite: async (podId: string, email?: string, playerId?: string): Promise<PodInvite> => {
    const params: { invitee_email?: string; invitee_player_id?: string } = {};
    if (email) params.invitee_email = email;
    if (playerId) params.invitee_player_id = playerId;

    const response = await api.post(`/pods/${podId}/invite`, null, { params });
    return response.data;
  },

  getPendingInvites: async (): Promise<PodInvite[]> => {
    const response = await api.get('/pods/invites/');
    return response.data;
  },

  acceptInvite: async (inviteId: string): Promise<{ message: string; pod_id: string; pod_name: string }> => {
    const response = await api.post(`/pods/invites/${inviteId}/accept`);
    return response.data;
  },

  declineInvite: async (inviteId: string): Promise<{ message: string }> => {
    const response = await api.post(`/pods/invites/${inviteId}/decline`);
    return response.data;
  },

  /** The pod's invite code, for its members and superusers. */
  getInviteCode: async (podId: string): Promise<PodInviteCode> => {
    const response = await api.get(`/pods/${podId}/invite-code`);
    return response.data;
  },

  /**
   * Joins the pod a code belongs to; an unknown code is a 404. Joining does not make it the
   * current pod: switch to `pod_id` afterwards (PodContext's refreshPods, then switchPod).
   */
  joinWithCode: async (code: string): Promise<JoinPodResponse> => {
    const response = await api.post('/pods/join', { code });
    return response.data;
  },
};

// Auth API Functions
export const accountApi = {
  // Permanently scrub the current account's personal data and sign out everywhere
  delete: async (): Promise<void> => {
    await api.delete('/auth/me');
  },

  // Everything stored about the current account
  export: async (): Promise<unknown> => {
    const response = await api.get('/auth/me/export');
    return response.data;
  },
};

export const authApi = {
  switchPod: async (podId: string): Promise<{ message: string; current_pod_id: string; pod_name: string }> => {
    const response = await api.post('/auth/switch-pod', null, {
      params: { pod_id: podId }
    });
    return response.data;
  },

  getMe: async (): Promise<Player & { pod_ids: string[]; current_pod_id?: string; is_superuser: boolean }> => {
    const response = await api.get('/auth/me');
    return response.data;
  },
};

// Pod Dynamics Types
export interface EloHistoryPoint {
  match_id: string;
  elo: number;
  change: number;
  date: string;
}

export interface EloHistoryData {
  history: EloHistoryPoint[];
  current_elo: number;
  peak_elo: number;
  lowest_elo: number;
  games_rated: number;
}

export interface PodSizePerformance {
  games: number;
  wins: number;
  win_rate: number;
}

export interface PlacementData {
  count: number;
  percentage: number;
}

export interface FirstPlayerStats {
  as_first: {
    games: number;
    wins: number;
    win_rate: number;
  };
  not_first: {
    games: number;
    wins: number;
    win_rate: number;
  };
}

export interface WinRateTrendPoint {
  game_number: number;
  date: string;
  win_rate: number;
}

export interface ConsistencyData {
  average_placement: number;
  standard_deviation: number;
  label: string;
  games_analyzed: number;
}

export interface PlayerTrendsData {
  pod_size_performance: Record<string, PodSizePerformance>;
  placement_distribution: Record<string, PlacementData>;
  first_player_stats: FirstPlayerStats;
  win_rate_trend: WinRateTrendPoint[];
  consistency: ConsistencyData;
  total_games: number;
  games_with_placement_data: number;
}

export interface PodDynamicsOverview {
  total_games: number;
  unique_winners: number;
  avg_duration_minutes: number | null;
  pod_balance_score: number | null;
}

// Head-to-Head Matchup Types
export interface MatchupStats {
  wins: number;
  losses: number;
  games: number;
  win_rate: number;
}

export interface MatchupPlayer {
  id: string;
  name: string;
}

export interface MatchupsData {
  players: MatchupPlayer[];
  matchups: Record<string, Record<string, MatchupStats>>;
}

// Games Together Types
export interface PartnerStats {
  player_id: string;
  player_name: string;
  avatar?: string | null;
  games_together: number;
  my_wins: number;
  their_wins: number;
  my_win_rate: number;
  their_win_rate: number;
}

export interface GamesTogetherData {
  total_games: number;
  partners: PartnerStats[];
  most_played_with: PartnerStats | null;
  best_partner: PartnerStats | null;
  nemesis: PartnerStats | null;
}

// Deck Stats Types
export interface CommanderStats {
  deck_id: string;
  name: string;
  games: number;
  wins: number;
  win_rate: number;
  tier: string;
  pilot: number | null;
  players: string[];
  colors: string[];
}

export interface PlayerDeckStats {
  deck_id: string;
  name: string;
  colors: string[];
  games: number;
  wins: number;
  win_rate: number;
}

export interface DeckStatsData {
  commanders: CommanderStats[];
  player_decks: PlayerDeckStats[];
  total_games: number;
}

// Color Stats Types
export interface ColorStat {
  games: number;
  wins: number;
  win_rate: number;
}

export interface MetaCompositionEntry {
  count: number;
  percentage: number;
}

export interface ColorStatsData {
  by_color: Record<string, ColorStat>;
  by_color_count: Record<string, ColorStat>;
  meta_composition: Record<string, MetaCompositionEntry>;
  total_games: number;
}

// Insights Types
export interface Insight {
  type: string;
  icon: string;
  title: string;
  description: string;
  priority: number;
}

export interface PodHealth {
  variety_score: number;
  unique_winners_recent: number;
  unique_winners_total: number;
  total_players: number;
  underdog_wins_recent: number;
  games_analyzed: number;
}

export interface InsightsData {
  insights: Insight[];
  pod_health: PodHealth;
}

// Calendar Types
export interface CalendarDay {
  date: string;
  count: number;
  weekday: number;
  month: number;
}

export interface CalendarStats {
  total_days_played: number;
  total_games: number;
  best_weekday: string | null;
  best_weekday_count: number;
  longest_gap_days: number;
  days_since_last_game: number | null;
  busiest_month: string | null;
  busiest_month_count: number;
  avg_games_per_play_day: number;
}

export interface CalendarData {
  calendar: CalendarDay[];
  stats: CalendarStats;
}

// Elimination Stats Types
export interface PlayerEliminationStats {
  player_id: string;
  player_name: string;
  avatar?: string | null;

  // Kill stats
  total_kills: number;
  kill_rate: number;
  max_kills_in_game: number;

  // Death stats
  total_deaths: number;
  times_scooped: number;
  times_killed: number;
  scoop_rate: number;

  // Placement stats
  average_placement: number;
  games_with_placement: number;
  first_place: number;
  second_place: number;
  third_place: number;
  fourth_plus: number;

  games_played: number;

  // Combat archetype
  kills_in_losses: number;
  archetype: string;
}

export interface HuntingPair {
  hunter_id: string;
  hunter_name: string;
  hunter_avatar?: string | null;
  prey_id: string;
  prey_name: string;
  prey_avatar?: string | null;
  hunter_kills: number;
  prey_kills: number;
  kill_ratio: number;
  games_together: number;
  label: string | null;
}

export interface EliminationStatsData {
  kill_leaders: PlayerEliminationStats[];
  scoop_leaders: PlayerEliminationStats[];
  placement_leaders: PlayerEliminationStats[];
  total_kills: number;
  total_scoops: number;
  total_games_with_elimination_data: number;
  scoop_rate_pod: number;
  avg_kills_per_game: number;
  hunting_pairs: HuntingPair[];
}

// Pod Dynamics API Functions
export const podDynamicsApi = {
  getEloHistory: async (playerId?: string, season?: SeasonParam): Promise<EloHistoryData> => {
    const response = await api.get('/pod-dynamics/elo-history', {
      params: seasonParams(season, { player_id: playerId })
    });
    return response.data;
  },

  getPlayerTrends: async (playerId?: string, season?: SeasonParam): Promise<PlayerTrendsData> => {
    const response = await api.get('/pod-dynamics/player-trends', {
      params: seasonParams(season, { player_id: playerId })
    });
    return response.data;
  },

  getOverview: async (season?: SeasonParam): Promise<PodDynamicsOverview> => {
    const response = await api.get('/pod-dynamics/overview', { params: seasonParams(season) });
    return response.data;
  },

  getMatchups: async (season?: SeasonParam): Promise<MatchupsData> => {
    const response = await api.get('/pod-dynamics/matchups', { params: seasonParams(season) });
    return response.data;
  },

  getGamesTogether: async (playerId?: string, season?: SeasonParam): Promise<GamesTogetherData> => {
    const response = await api.get('/pod-dynamics/games-together', {
      params: seasonParams(season, { player_id: playerId })
    });
    return response.data;
  },

  getDeckStats: async (season?: SeasonParam): Promise<DeckStatsData> => {
    const response = await api.get('/pod-dynamics/deck-stats', { params: seasonParams(season) });
    return response.data;
  },

  getColorStats: async (season?: SeasonParam): Promise<ColorStatsData> => {
    const response = await api.get('/pod-dynamics/color-stats', { params: seasonParams(season) });
    return response.data;
  },

  getInsights: async (season?: SeasonParam): Promise<InsightsData> => {
    const response = await api.get('/pod-dynamics/insights', { params: seasonParams(season) });
    return response.data;
  },

  // Always the last 365 days (not season-scoped)
  getCalendar: async (): Promise<CalendarData> => {
    const response = await api.get('/pod-dynamics/calendar');
    return response.data;
  },

  getEliminationStats: async (season?: SeasonParam): Promise<EliminationStatsData> => {
    const response = await api.get('/pod-dynamics/elimination-stats', { params: seasonParams(season) });
    return response.data;
  },
};

// Event API Functions
export const eventApi = {
  getBusyPlayers: async (): Promise<BusyPlayersResponse> => {
    const response = await api.get('/events/busy-players');
    return response.data;
  },

  create: async (request: CreateEventRequest): Promise<TournamentEvent> => {
    const response = await api.post('/events/', request);
    return response.data;
  },

  getById: async (id: string): Promise<TournamentEvent> => {
    const response = await api.get(`/events/${id}`);
    return response.data;
  },

  getByPod: async (podId: string): Promise<TournamentEvent[]> => {
    const response = await api.get(`/events/pod/${podId}`);
    return response.data;
  },

  delete: async (id: string): Promise<void> => {
    await api.delete(`/events/${id}`);
  },

  start: async (id: string): Promise<TournamentEvent> => {
    const response = await api.post(`/events/${id}/start`);
    return response.data;
  },

  startMatch: async (
    eventId: string,
    round: number,
    podIndex: number,
  ): Promise<{ event_id: string; event_round: number; pod_index: number; player_ids: string[] }> => {
    const response = await api.post(`/events/${eventId}/rounds/${round}/pods/${podIndex}/start-match`);
    return response.data;
  },

  cancelMatch: async (
    eventId: string,
    round: number,
    podIndex: number,
  ): Promise<{ status: string; pod_index: number }> => {
    const response = await api.post(`/events/${eventId}/rounds/${round}/pods/${podIndex}/cancel-match`);
    return response.data;
  },

  completeMatch: async (
    eventId: string,
    round: number,
    podIndex: number,
    matchId: string,
    isAltWin: boolean,
  ): Promise<TournamentEvent> => {
    const response = await api.post(
      `/events/${eventId}/rounds/${round}/pods/${podIndex}/complete-match`,
      { match_id: matchId, is_alt_win: isAltWin },
    );
    return response.data;
  },

  advanceRound: async (id: string): Promise<TournamentEvent> => {
    const response = await api.post(`/events/${id}/advance-round`);
    return response.data;
  },

  complete: async (id: string): Promise<TournamentEvent> => {
    const response = await api.post(`/events/${id}/complete`);
    return response.data;
  },

  cancel: async (id: string): Promise<TournamentEvent> => {
    const response = await api.post(`/events/${id}/cancel`);
    return response.data;
  },

  setDeck: async (
    eventId: string,
    round: number,
    podIndex: number,
    playerId: string,
    deckId: string,
  ): Promise<{ status: string; player_id: string; deck_name: string }> => {
    const response = await api.post(
      `/events/${eventId}/rounds/${round}/pods/${podIndex}/set-deck`,
      { player_id: playerId, deck_id: deckId },
    );
    return response.data;
  },

  getLive: async (id: string): Promise<TournamentEvent> => {
    const response = await axios.get(`/api/events/${id}/live`);
    return response.data;
  },

  updateGameState: async (
    eventId: string,
    round: number,
    podIndex: number,
    state: { elapsed_seconds: number; player_states: Record<string, { player_id: string; life: number; eliminated: boolean; eliminated_by_player_id?: string; elimination_type?: string }> },
  ): Promise<void> => {
    await api.put(`/events/${eventId}/rounds/${round}/pods/${podIndex}/game-state`, state);
  },

  searchSets: async (query: string): Promise<DraftSet[]> => {
    const response = await api.get('/events/sets/search', { params: { q: query } });
    return response.data;
  },

  registerDraftDeck: async (
    eventId: string,
    deck: { player_id: string; name: string; colors: string[]; commander?: string; commander_image_url?: string }
  ): Promise<TournamentEvent> => {
    const response = await api.post(`/events/${eventId}/draft-decks`, deck);
    return response.data;
  },
};

// Game nights (backend/app/schemas/game_nights.py)
export type RsvpAnswer = 'going' | 'maybe' | 'no';
export type NightStatus = 'upcoming' | 'live' | 'over' | 'wrapped' | 'cancelled';

export interface NightRsvp {
  player_id: string | null;
  discord_user_id: string | null;
  display_name: string;
  answer: RsvpAnswer;
  /** A Pod Pal player's picture (their own, then Google's). */
  avatar: string | null;
  updated_at: string;
}

export interface GameNight {
  id: string;
  pod_id: string;
  title: string;
  /** ISO instants with an offset. */
  starts_at: string;
  ends_at: string;
  location: string | null;
  notes: string | null;
  host_player_id: string | null;
  host_name: string | null;
  created_by: string | null;
  created_from: 'app' | 'discord';
  status: NightStatus;
  rsvps: NightRsvp[];
  my_rsvp: RsvpAnswer | null;
  game_count: number;
  /** Each game's winner, in the order the games were played (the night's strip of art). */
  winners: NightWinner[];
  /** The night's winner, once it has games. */
  mvp: { player_id: string; player_name: string } | null;
  /** The night's card in the pod's Discord channel. */
  discord_url: string | null;
  cancelled_at: string | null;
  wrapped_at: string | null;
  created_at: string;
}

export interface NightWinner {
  match_id: string;
  player_id: string;
  player_name: string;
  deck_name: string;
  commander_image_url: string | null;
}

export interface WrapupMoment {
  match_id: string;
  seconds: number;
}

export interface WrapupFastestWin extends WrapupMoment {
  player_id: string;
  player_name: string;
  deck_name: string;
}

export interface WrapupPlayer {
  player_id: string;
  player_name: string;
  /** Their own picture, then Google's. */
  avatar: string | null;
  games: number;
  wins: number;
  knockouts: number;
  scoops: number;
  first_bloods: number;
  elo_change: number | null;
}

export interface WrapupDeck {
  deck_id: string;
  deck_name: string;
  player_id: string;
  player_name: string;
  colors: string[];
  games: number;
  wins: number;
  commander: string | null;
  commander_image_url: string | null;
}

export interface Wrapup {
  games: number;
  table_seconds: number;
  longest_game: WrapupMoment | null;
  fastest_win: WrapupFastestWin | null;
  mvp: { player_id: string; player_name: string; wins: number; games: number } | null;
  most_knockouts: { player_id: string; player_name: string; count: number } | null;
  players: WrapupPlayer[];
  scoops: number;
  alt_wins: number;
  went_first_games: number;
  went_first_wins: number;
  decks: WrapupDeck[];
  winner_colors: Record<string, number>;
  turnout: { going: number; played: number; no_shows: string[]; walk_ins: string[] };
}

export interface GameNightDetail extends GameNight {
  /** Newest first. */
  games: RecordedGame[];
  /** Null until the night has games. */
  wrapup: Wrapup | null;
}

export interface CreateNightRequest {
  pod_id: string;
  title: string;
  starts_at: string;
  ends_at: string;
  location?: string | null;
  notes?: string | null;
  host_player_id?: string | null;
}

/** Only the fields being changed; an empty location or notes clears it. */
export type UpdateNightRequest = Partial<Omit<CreateNightRequest, 'pod_id'>>;

export const gameNightApi = {
  create: async (request: CreateNightRequest): Promise<GameNightDetail> => {
    const response = await api.post('/game-nights/', request);
    return response.data;
  },

  /** Upcoming and live nights first (soonest first), then past ones (latest first). */
  getByPod: async (podId: string): Promise<GameNight[]> => {
    const response = await api.get(`/game-nights/pod/${podId}`);
    return response.data;
  },

  getById: async (id: string): Promise<GameNightDetail> => {
    const response = await api.get(`/game-nights/${id}`);
    return response.data;
  },

  update: async (id: string, changes: UpdateNightRequest): Promise<GameNightDetail> => {
    const response = await api.put(`/game-nights/${id}`, changes);
    return response.data;
  },

  rsvp: async (id: string, answer: RsvpAnswer): Promise<GameNightDetail> => {
    const response = await api.put(`/game-nights/${id}/rsvp`, { answer });
    return response.data;
  },

  cancel: async (id: string): Promise<GameNightDetail> => {
    const response = await api.post(`/game-nights/${id}/cancel`);
    return response.data;
  },

  /** Wraps the night up now. */
  end: async (id: string): Promise<GameNightDetail> => {
    const response = await api.post(`/game-nights/${id}/end`);
    return response.data;
  },
};

// Discord (backend/app/routers/discord.py)
export interface DiscordPodStatus {
  /** The server has a Discord application set up. */
  available: boolean;
  connected: boolean;
  guild_name: string | null;
  channel_id: string | null;
  channel_name: string | null;
}

export interface DiscordChannel {
  id: string;
  name: string;
}

export const discordApi = {
  getPod: async (podId: string): Promise<DiscordPodStatus> => {
    const response = await api.get(`/discord/pods/${podId}`);
    return response.data;
  },

  /**
   * Where to send a pod admin to add the bot; Discord comes back to /pod?discord=connected|cancelled|failed.
   * The device's timezone becomes the pod's, for reading times typed in Discord.
   */
  connectUrl: async (podId: string): Promise<{ url: string }> => {
    let timezone: string | undefined;
    try {
      timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || undefined;
    } catch {
      timezone = undefined;
    }
    const response = await api.get(`/discord/pods/${podId}/connect-url`, { params: { return_to: 'web', timezone } });
    return response.data;
  },

  channels: async (podId: string): Promise<DiscordChannel[]> => {
    const response = await api.get(`/discord/pods/${podId}/channels`);
    return response.data;
  },

  setChannel: async (podId: string, channelId: string): Promise<DiscordPodStatus> => {
    const response = await api.put(`/discord/pods/${podId}/channel`, { channel_id: channelId });
    return response.data;
  },

  disconnect: async (podId: string): Promise<DiscordPodStatus> => {
    const response = await api.delete(`/discord/pods/${podId}`);
    return response.data;
  },

  /**
   * Where Settings sends the player to link Discord, null when the server has no Discord application. Discord
   * comes back to /me/settings?discord=, with a link token, cancelled or failed.
   */
  linkUrl: async (): Promise<{ url: string | null }> => {
    const response = await api.get('/discord/link/url', { params: { return_to: 'web' } });
    return response.data;
  },

  /** The Discord name a link token carries. */
  linkPreview: async (token: string): Promise<{ discord_username: string }> => {
    const response = await api.get('/discord/link', { params: { t: token } });
    return response.data;
  },

  link: async (token: string): Promise<{ discord_username: string | null }> => {
    const response = await api.post('/discord/link', { token });
    return response.data;
  },

  unlink: async (): Promise<{ discord_username: string | null }> => {
    const response = await api.delete('/discord/link');
    return response.data;
  },
};

// Push (backend/app/routers/push.py)
export interface PushTargetRequest {
  kind: 'web' | 'expo';
  /** For the web: JSON.stringify of the PushSubscription. */
  token: string;
}

export const pushApi = {
  /** The VAPID public key; null when the server sends no web push. */
  webKey: async (): Promise<{ public_key: string | null }> => {
    const response = await api.get('/push/web-key');
    return response.data;
  },

  addTarget: async (target: PushTargetRequest): Promise<{ ok: boolean }> => {
    const response = await api.post('/push/targets', target);
    return response.data;
  },

  removeTarget: async (target: PushTargetRequest): Promise<{ ok: boolean }> => {
    const response = await api.post('/push/targets/remove', target);
    return response.data;
  },
};

export default api;
