/**
 * Dice: the die each player rolls for first player in the live game, picked in Customize.
 *
 * Eight calm dice are everyone's. Eight loud ones, each with its own roll, landing and a win that
 * takes over the seat, are for players in a pod on Pod Pal Plus. A die once picked is kept, so a
 * player who leaves their Plus pod still rolls it. The server (backend/app/services/dice.py) holds
 * the same ids and checks the same rule.
 */

export const CALM_DICE = ['standard', 'obsidian', 'bone', 'brass', 'marble', 'neon', 'nixie', 'flap'] as const;
export const LOUD_DICE = ['molten', 'void', 'storm', 'prism', 'slime', 'mech', 'idol', 'gremlin'] as const;

export type CalmDieId = (typeof CALM_DICE)[number];
export type LoudDieId = (typeof LOUD_DICE)[number];
export type DieId = CalmDieId | LoudDieId;

export interface DieSkin {
  id: DieId;
  name: string;
  loud: boolean;
  /** The face it shows when it's on show: Customize's tiles and preview */
  face: number;
  /** The seat its preview opens on, 1-6 */
  seat: number;
}

/** Every die, in Customize's order. Faces and seats are Milo's (fx/dice.html, fx/wild.html). */
export const DICE: readonly DieSkin[] = [
  { id: 'standard', name: 'Standard', loud: false, face: 14, seat: 1 },
  { id: 'obsidian', name: 'Obsidian', loud: false, face: 20, seat: 2 },
  { id: 'bone', name: 'Bone', loud: false, face: 9, seat: 4 },
  { id: 'brass', name: 'Brass', loud: false, face: 17, seat: 3 },
  { id: 'marble', name: 'Marble', loud: false, face: 11, seat: 5 },
  { id: 'neon', name: 'Neon', loud: false, face: 19, seat: 6 },
  { id: 'nixie', name: 'Nixie', loud: false, face: 7, seat: 1 },
  { id: 'flap', name: 'Split-flap', loud: false, face: 16, seat: 2 },
  { id: 'molten', name: 'Molten', loud: true, face: 20, seat: 6 },
  { id: 'void', name: 'Void', loud: true, face: 17, seat: 1 },
  { id: 'storm', name: 'Storm', loud: true, face: 19, seat: 3 },
  { id: 'prism', name: 'Prism', loud: true, face: 14, seat: 2 },
  { id: 'slime', name: 'Slime', loud: true, face: 11, seat: 5 },
  { id: 'mech', name: 'Mech', loud: true, face: 18, seat: 4 },
  { id: 'idol', name: 'Idol', loud: true, face: 20, seat: 4 },
  { id: 'gremlin', name: 'Gremlin', loud: true, face: 13, seat: 2 },
];

export const DEFAULT_DIE: DieId = 'standard';

const BY_ID = new Map<string, DieSkin>(DICE.map((d) => [d.id, d]));

/** The die a player rolls: theirs, or Standard when they have none (guests, or never picked). */
export function dieOf(id: string | null | undefined): DieId {
  return id && BY_ID.has(id) ? (id as DieId) : DEFAULT_DIE;
}

export function dieSkin(id: string | null | undefined): DieSkin {
  return BY_ID.get(dieOf(id))!;
}

export function isLoudDie(id: string | null | undefined): boolean {
  return dieSkin(id).loud;
}

/**
 * Whether a player may pick this die: the calm ones always; a loud one with Plus, or when it's
 * the one they already have.
 */
export function canPickDie(id: DieId, player: { hasPlus: boolean; current?: string | null }): boolean {
  return !isLoudDie(id) || player.hasPlus || dieOf(player.current) === id;
}
