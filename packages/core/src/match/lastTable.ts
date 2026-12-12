/**
 * "Same table": the last game's setup, ready to deal again. The apps keep one
 * on the device when a game is saved (lastTableFromState, serializeLastTable,
 * parseLastTable); when there is none, the pod's most recent match stands in
 * (lastTableFromMatch), which knows who played what but not where they sat,
 * their life or the facing.
 */
import { getFacing, normalizeFacing } from '../game/facing';
import type { Facing, MatchState, PlayerSlot } from '../types/game';

export interface LastTableSeat {
  /** Seat position, as in PlayerSlot */
  position: number;
  /** Null for a guest */
  playerId: string | null;
  playerName: string;
  deckId: string | null;
  deckName: string;
  commanderName: string;
  commanderImageUrl: string;
  isGuest: boolean;
  borrowedFromPlayerId?: string | null;
  borrowedFromPlayerName?: string | null;
  killMessages?: string[];
  /** The player's die, read fresh from the pod when the table comes back (not kept on the device) */
  dice?: string | null;
}

export interface LastTable {
  playerCount: number;
  startingLife: number;
  facing: Facing;
  /** Everyone at the table, in position order */
  players: LastTableSeat[];
}

/** Commander's usual starting life, for a table rebuilt from a match (which doesn't record it) */
export const LAST_TABLE_LIFE = 40;

function byPosition(a: LastTableSeat, b: LastTableSeat): number {
  return a.position - b.position;
}

/** The table of a game in progress or just finished: what to keep on the device when it is saved */
export function lastTableFromState(state: MatchState): LastTable {
  const players = state.players
    .filter((slot) => slot.playerId !== null || slot.isGuest)
    .map((slot): LastTableSeat => {
      const seat: LastTableSeat = {
        position: slot.position,
        playerId: slot.playerId,
        playerName: slot.playerName,
        deckId: slot.deckId,
        deckName: slot.deckName,
        commanderName: slot.commanderName,
        commanderImageUrl: slot.commanderImageUrl,
        isGuest: slot.isGuest,
      };
      if (slot.borrowedFromPlayerId) {
        seat.borrowedFromPlayerId = slot.borrowedFromPlayerId;
        seat.borrowedFromPlayerName = slot.borrowedFromPlayerName ?? null;
      }
      if (slot.killMessages && slot.killMessages.length > 0) seat.killMessages = [...slot.killMessages];
      return seat;
    })
    .sort(byPosition);
  return {
    playerCount: players.length,
    startingLife: state.startingLife,
    facing: getFacing(state),
    players,
  };
}

/** The parts of a match response's seat a table is rebuilt from */
export interface LastTableMatchPlayer {
  player_id: string;
  player_name: string;
  deck_id?: string | null;
  deck_name?: string | null;
  commander_image_url?: string | null;
  borrowed_from_player_id?: string | null;
  borrowed_from_player_name?: string | null;
}

/** The parts of a match response a table is rebuilt from */
export interface LastTableMatch {
  players: readonly LastTableMatchPlayer[];
}

/**
 * A table from the pod's most recent match. Players sit in the order the
 * match lists them, at 40 life, facing across, unless `defaults` says
 * otherwise. Null when there is no match or nobody in it.
 */
export function lastTableFromMatch(
  match: LastTableMatch | null | undefined,
  defaults: { startingLife?: number; facing?: Facing } = {},
): LastTable | null {
  const seats = match?.players ?? [];
  if (seats.length === 0) return null;
  return {
    playerCount: seats.length,
    startingLife: defaults.startingLife ?? LAST_TABLE_LIFE,
    facing: defaults.facing ?? 'across',
    players: seats.map((seat, index): LastTableSeat => {
      const player: LastTableSeat = {
        position: index + 1,
        playerId: seat.player_id,
        playerName: seat.player_name,
        deckId: seat.deck_id ?? null,
        deckName: seat.deck_name ?? '',
        commanderName: '',
        commanderImageUrl: seat.commander_image_url ?? '',
        isGuest: false,
      };
      if (seat.borrowed_from_player_id) {
        player.borrowedFromPlayerId = seat.borrowed_from_player_id;
        player.borrowedFromPlayerName = seat.borrowed_from_player_name ?? null;
      }
      return player;
    }),
  };
}

/** The table's players as tracker slots, in position order */
export function lastTableSlots(table: LastTable): PlayerSlot[] {
  return [...table.players].sort(byPosition).map((seat) => ({ ...seat }));
}

/** A table as the string to keep on the device */
export function serializeLastTable(table: LastTable): string {
  return JSON.stringify(table);
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function textOrNull(value: unknown): string | null {
  return typeof value === 'string' && value !== '' ? value : null;
}

function parseSeat(value: unknown): LastTableSeat | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  const position = raw.position;
  if (typeof position !== 'number' || !Number.isInteger(position) || position < 1) return null;
  const playerId = textOrNull(raw.playerId);
  const isGuest = raw.isGuest === true;
  // An empty slot is nobody at the table
  if (playerId === null && !isGuest) return null;
  const seat: LastTableSeat = {
    position,
    playerId,
    playerName: text(raw.playerName),
    deckId: textOrNull(raw.deckId),
    deckName: text(raw.deckName),
    commanderName: text(raw.commanderName),
    commanderImageUrl: text(raw.commanderImageUrl),
    isGuest,
  };
  const borrowedFrom = textOrNull(raw.borrowedFromPlayerId);
  if (borrowedFrom) {
    seat.borrowedFromPlayerId = borrowedFrom;
    seat.borrowedFromPlayerName = textOrNull(raw.borrowedFromPlayerName);
  }
  if (Array.isArray(raw.killMessages)) {
    const messages = raw.killMessages.filter((message): message is string => typeof message === 'string');
    if (messages.length > 0) seat.killMessages = messages;
  }
  return seat;
}

/**
 * A table read back from the device: the string serializeLastTable() wrote,
 * or the value already parsed. Null when there is nothing usable. A table
 * kept before Facing existed faces across; one with no usable life starts at
 * 40.
 */
export function parseLastTable(stored: unknown): LastTable | null {
  let value = stored;
  if (typeof stored === 'string') {
    try {
      value = JSON.parse(stored);
    } catch {
      return null;
    }
  }
  if (!value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  if (!Array.isArray(raw.players)) return null;

  const taken = new Set<number>();
  const players: LastTableSeat[] = [];
  for (const entry of raw.players) {
    const seat = parseSeat(entry);
    if (!seat || taken.has(seat.position)) continue;
    taken.add(seat.position);
    players.push(seat);
  }
  if (players.length === 0) return null;

  const life = raw.startingLife;
  return {
    playerCount: players.length,
    startingLife: typeof life === 'number' && Number.isFinite(life) && life > 0 ? life : LAST_TABLE_LIFE,
    facing: normalizeFacing(raw.facing),
    players: players.sort(byPosition),
  };
}
