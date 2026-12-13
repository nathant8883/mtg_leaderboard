/** Shared logic for the play screens, used by both the web and the native app. */
import { DEFAULT_FACING, normalizeFacing } from '../game/facing';
import { MAX_SEATS, MIN_SEATS, seatGeometry, seatSlotCount, type SeatSlot } from '../game/seatGeometry';
import type { LastTable, LastTableSeat } from '../match/lastTable';
import { clamp01, easeOutCubic } from '../motion/easing';
import { LOADING_STILL_MS, loadingKnotTimeline, type LoadingKnotFrame } from '../motion/loadingKnot';
import type { ActiveGameState, Facing, PlayerSlot } from '../types/game';

/* ---------- New game ---------- */

/** The table sizes New game offers */
export const PLAYER_COUNTS: readonly number[] = Array.from({ length: MAX_SEATS - MIN_SEATS + 1 }, (_, i) => MIN_SEATS + i);

/** The life totals New game offers by name; anything else goes through Other */
export const LIFE_PRESETS: readonly number[] = [20, 30, 40];

/** The range a starting life has always been allowed */
export const MIN_STARTING_LIFE = 1;
export const MAX_STARTING_LIFE = 200;

export function isLifePreset(life: number): boolean {
  return LIFE_PRESETS.includes(life);
}

/**
 * What was typed into Other as a starting life: a whole number in the allowed
 * range, or null for anything else (nothing typed yet, letters, 0, 201).
 */
export function parseStartingLife(text: string): number | null {
  const trimmed = text.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const life = Number(trimmed);
  return life >= MIN_STARTING_LIFE && life <= MAX_STARTING_LIFE ? life : null;
}

/**
 * The three ways of facing as New game draws them, on a 34 by 20 grid: the
 * phone (a rounded rectangle from 1,1 to 33,19, corners 4) and an arrowhead
 * toward each side that reads it. From the design's screens/setup.html.
 */
export const FACING_GLYPH = {
  width: 34,
  height: 20,
  strokeWidth: 1.6,
  phone: { x: 1, y: 1, width: 32, height: 18, rx: 4 },
  arrows: {
    across: 'M13 6.5l4-3 4 3M13 13.5l4 3 4-3',
    outward: 'M13 6.5l4-3 4 3M13 13.5l4 3 4-3M8 7l-3 3 3 3M26 7l3 3-3 3',
    oneway: 'M9 13.5l4 3 4-3M17 13.5l4 3 4-3',
  } satisfies Record<Facing, string>,
} as const;

/* ---------- The table preview ---------- */

export interface PreviewTable {
  /** Column weights, left to right; the two rows are equal */
  columns: number[];
  /** The seats a game started from here fills: positions 1..playerCount */
  seats: SeatSlot[];
}

/**
 * The table New game draws. It is seatGeometry's table without the spare slot
 * of a 3- or 5-player table facing across or one way: that corner stays open,
 * as it does in the game.
 */
export function previewTable(playerCount: number, facing: Facing = DEFAULT_FACING): PreviewTable {
  const geometry = seatGeometry(playerCount, facing);
  return { columns: geometry.columns, seats: geometry.slots.slice(0, geometry.playerCount) };
}

/** How long the preview takes to redraw */
export const PREVIEW_REDRAW_MS = 320;

/**
 * One seat of the preview as it redraws: each fades and scales in, a little
 * after the one before. A port of draw() in the design's screens/setup.html.
 * `index` is the seat's place in the table (0 first); from PREVIEW_REDRAW_MS
 * on every seat is fully in.
 */
export function previewSeatFrame(elapsedMs: number, index: number): { opacity: number; scale: number } {
  const elapsed = Number.isFinite(elapsedMs) ? elapsedMs : 0;
  if (elapsed >= PREVIEW_REDRAW_MS) return { opacity: 1, scale: 1 };
  const eased = easeOutCubic(elapsed / PREVIEW_REDRAW_MS);
  const k = clamp01(eased * 1.4 - index * 0.08);
  return { opacity: k, scale: 0.9 + 0.1 * k };
}

/* ---------- Seats ---------- */

/** A slot of the table nobody has been given yet */
export function emptySeat(position: number): PlayerSlot {
  return {
    position,
    playerId: null,
    playerName: '',
    deckId: null,
    deckName: '',
    commanderName: '',
    commanderImageUrl: '',
    isGuest: false,
  };
}

/**
 * Every slot seat assignment lays out for a table, with `seated` in their own
 * seats and the rest open. A game keeps only the seats that were taken, so
 * this is also how the whole table comes back for the next game.
 */
export function tableSlots(playerCount: number, facing: Facing, seated: readonly PlayerSlot[] = []): PlayerSlot[] {
  const total = Math.max(seatSlotCount(playerCount, facing), ...seated.map((slot) => slot.position));
  return Array.from({ length: total }, (_, i) => seated.find((slot) => slot.position === i + 1) ?? emptySeat(i + 1));
}

/* ---------- Same table ---------- */

/** Where the last table is kept on the device: one per pod */
export function lastTableKey(podId?: string | null): string {
  return podId ? `podpal.lastTable.${podId}` : 'podpal.lastTable';
}

/** The parts of a pod's player a table is checked against */
export interface TablePlayer {
  id?: string | null;
  name: string;
  picture?: string | null;
  custom_avatar?: string | null;
  kill_messages?: string[] | null;
  dice?: string | null;
}

/** The parts of a pod's deck a table is checked against */
export interface TableDeck {
  id?: string | null;
  name: string;
  player_id: string;
  commander: string;
  commander_image_url?: string | null;
  disabled?: boolean | null;
  dice?: string | null;
}

/**
 * The die a seat rolls for first player: its deck's own die when the deck has
 * one, whoever plays it, otherwise the player's.
 */
export function seatDice(
  player: { dice?: string | null } | null | undefined,
  deck?: { dice?: string | null } | null,
): string | null {
  return deck?.dice || player?.dice || null;
}

/**
 * A kept table checked against the pod as it is now, ready for seat
 * assignment. A player's seat comes back when they are still in the pod and
 * their deck still exists and is enabled, with today's names, art and kill
 * messages; a borrowed deck stays borrowed. A seat that fails either test
 * comes back open. A guest's seat comes back as it was kept. Null when nobody
 * is left.
 */
export function restoreLastTable(
  table: LastTable | null | undefined,
  pod: { players: readonly TablePlayer[]; decks: readonly TableDeck[] },
): LastTable | null {
  if (!table) return null;
  const players = new Map(pod.players.filter((player) => player.id).map((player) => [player.id as string, player]));
  const decks = new Map(pod.decks.filter((deck) => deck.id).map((deck) => [deck.id as string, deck]));

  const seats: LastTableSeat[] = [];
  const taken = new Set<string>();
  for (const seat of table.players) {
    if (seat.playerId && taken.has(seat.playerId)) continue;
    if (seat.isGuest) {
      if (seat.playerId) taken.add(seat.playerId);
      seats.push({ ...seat });
      continue;
    }
    if (!seat.playerId || !seat.deckId) continue;
    const player = players.get(seat.playerId);
    const deck = decks.get(seat.deckId);
    if (!player || !deck || deck.disabled) continue;
    taken.add(seat.playerId);
    const restored: LastTableSeat = {
      position: seat.position,
      playerId: seat.playerId,
      playerName: player.name,
      deckId: seat.deckId,
      deckName: deck.name,
      commanderName: deck.commander,
      commanderImageUrl: deck.commander_image_url ?? '',
      isGuest: false,
    };
    if (deck.player_id !== seat.playerId) {
      restored.borrowedFromPlayerId = deck.player_id;
      restored.borrowedFromPlayerName = players.get(deck.player_id)?.name ?? seat.borrowedFromPlayerName ?? null;
    }
    if (player.kill_messages && player.kill_messages.length > 0) restored.killMessages = [...player.kill_messages];
    const dice = seatDice(player, deck);
    if (dice) restored.dice = dice;
    seats.push(restored);
  }
  if (seats.length === 0) return null;

  const facing = normalizeFacing(table.facing);
  const playerCount = Math.min(MAX_SEATS, Math.max(MIN_SEATS, table.playerCount, seats.length));
  // Seats the table has no slot for (kept on a table of another shape) are dealt in order instead
  const slots = seatSlotCount(playerCount, facing);
  const fits = seats.every((seat) => seat.position <= slots);
  const placed = fits ? seats : seats.map((seat, index) => ({ ...seat, position: index + 1 }));
  return {
    playerCount,
    startingLife: table.startingLife,
    facing,
    players: placed.sort((a, b) => a.position - b.position),
  };
}

export interface TableFace {
  /** The player's id, or a made-up key for a guest without one */
  key: string;
  /** Null for a guest */
  playerId: string | null;
  name: string;
  /** Their own picture, then their Google one; null when they have neither */
  photo: string | null;
}

/** The faces on the Same table chip, in seat order */
export function tableFaces(table: LastTable, players: readonly TablePlayer[]): TableFace[] {
  return table.players.map((seat) => {
    const player = seat.isGuest ? undefined : players.find((candidate) => candidate.id && candidate.id === seat.playerId);
    return {
      key: seat.playerId ?? `seat-${seat.position}`,
      playerId: seat.isGuest ? null : seat.playerId,
      name: player?.name ?? seat.playerName,
      photo: player?.custom_avatar || player?.picture || null,
    };
  });
}

/* ---------- Winner ---------- */

/** A game's length as the winner screen writes it: "1h 12m", "48m", "35s" */
export function formatWinnerLength(seconds: number): string {
  const total = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  if (hours > 0) return `${hours}h ${minutes}m`;
  if (minutes > 0) return `${minutes}m`;
  return `${total}s`;
}

export interface Placing {
  /** 2 for second and so on; null for a player who was still in when the game was called */
  place: number | null;
  player: PlayerSlot;
}

/**
 * The winner and everyone else in finishing order, numbered exactly as
 * buildMatchRequest() numbers them for the saved match: the last player out is
 * second. Players who were never put out follow in seat order, without a place.
 */
export function winnerPlacings(
  players: readonly PlayerSlot[],
  gameState: ActiveGameState | null | undefined,
  winnerPosition: number | null | undefined,
): { winner: PlayerSlot | null; others: Placing[] } {
  const states = gameState?.playerStates ?? {};
  const winner =
    (winnerPosition ? players.find((player) => player.position === winnerPosition) : undefined) ??
    (gameState ? players.find((player) => states[player.position] && !states[player.position].eliminated) : undefined) ??
    null;

  const out = players
    .filter((player) => states[player.position]?.eliminated && states[player.position]?.eliminatedAt)
    .sort((a, b) => (states[b.position].eliminatedAt as number) - (states[a.position].eliminatedAt as number));
  const stillIn = players.filter((player) => player !== winner && !out.includes(player));

  const others: Placing[] = [];
  // An alternative win: everyone still in shares 2nd, and those already out follow in the order they went
  if (gameState?.altWin && stillIn.length > 0) {
    for (const player of stillIn) others.push({ place: 2, player });
    out.filter((player) => player !== winner).forEach((player, index) => others.push({ place: index + 3, player }));
    return { winner, others };
  }
  out.forEach((player, index) => {
    if (player !== winner) others.push({ place: index + 2, player });
  });
  for (const player of stillIn) others.push({ place: null, player });
  return { winner, others };
}

/* ---------- Loading ---------- */

/**
 * The loading screen once the app has taken it over from the launch screen
 * (the web's first paint, the native splash). The launch screen is the
 * design's still frame, so the app's clock starts there: the first frame it
 * draws is the one already on screen, then the loop carries on.
 */
export function loadingKnotAfterLaunch(elapsedMs: number): LoadingKnotFrame {
  const elapsed = Number.isFinite(elapsedMs) ? Math.max(0, elapsedMs) : 0;
  return loadingKnotTimeline(LOADING_STILL_MS + elapsed);
}

/** Where the timeline is when a native app takes the screen over from its splash: the wordmark is about to come in */
export const LOADING_AFTER_SPLASH_MS = 700;
/** The timeline's last drop lands here: 120 in, three more 150 apart, 420 each */
const LOADING_KNOT_IN_MS = 990;

/**
 * The loading screen once a native app has taken it over from its splash. The
 * splash is the knot alone, still and whole, so the first frame is exactly
 * that: every drop in, no glow, no wordmark, no bar. From there the timeline
 * plays on (the glow rises, the wordmark and the bar come in) with the drops
 * held whole until its own have landed, and then round the loop as designed.
 */
export function loadingKnotAfterSplash(elapsedMs: number): LoadingKnotFrame {
  const elapsed = Number.isFinite(elapsedMs) ? Math.max(0, elapsedMs) : 0;
  const at = LOADING_AFTER_SPLASH_MS + elapsed;
  const frame = loadingKnotTimeline(at);
  if (at >= LOADING_KNOT_IN_MS) return frame;
  return { ...frame, petals: frame.petals.map(() => ({ opacity: 1, scale: 1 })) };
}
