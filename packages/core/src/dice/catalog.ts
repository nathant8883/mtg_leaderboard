/**
 * Dice: the die each player rolls for first player in the live game, picked in Customize.
 *
 * Eight calm dice are everyone's. Everything else needs a pod on Pod Pal Plus: eight loud ones,
 * each with its own roll, landing and a win that takes over the seat; eight tribe dice, one per
 * creature type; and ten colour pairs, each split between two colours and themed on the deck style
 * the pair is known for. A die once picked is kept, so a player who leaves their Plus pod still
 * rolls it. The server (backend/app/services/dice.py) holds the same ids and checks the same rule.
 */

export const CALM_DICE = ['standard', 'obsidian', 'bone', 'brass', 'marble', 'neon', 'nixie', 'flap'] as const;
export const LOUD_DICE = ['molten', 'void', 'storm', 'prism', 'slime', 'mech', 'idol', 'gremlin'] as const;
export const TRIBE_DICE = ['angel', 'vampire', 'dragon', 'elf', 'goblin', 'zombie', 'merfolk', 'dinosaur'] as const;
export const PAIR_DICE = [
  'pair-wu',
  'pair-ub',
  'pair-br',
  'pair-rg',
  'pair-gw',
  'pair-wb',
  'pair-ur',
  'pair-bg',
  'pair-rw',
  'pair-gu',
] as const;

export type CalmDieId = (typeof CALM_DICE)[number];
export type LoudDieId = (typeof LOUD_DICE)[number];
export type TribeDieId = (typeof TRIBE_DICE)[number];
export type PairDieId = (typeof PAIR_DICE)[number];
export type DieId = CalmDieId | LoudDieId | TribeDieId | PairDieId;

/** How a die is drawn: each family is its own port of Milo's */
export type DieFamily = 'calm' | 'loud' | 'tribe' | 'pair';

export interface DieSkin {
  id: DieId;
  name: string;
  family: DieFamily;
  /** Needs a pod on Pod Pal Plus to pick */
  plus: boolean;
  /** A colour pair's two colours, "White–Blue" */
  colours?: string;
  /** The face it shows when it's on show: Customize's tiles and preview */
  face: number;
  /** The seat its preview opens on, 1-6 */
  seat: number;
}

const calm = (id: CalmDieId, name: string, face: number, seat: number): DieSkin => ({ id, name, family: 'calm', plus: false, face, seat });
const loud = (id: LoudDieId, name: string, face: number, seat: number): DieSkin => ({ id, name, family: 'loud', plus: true, face, seat });
const tribe = (id: TribeDieId, name: string, face: number, seat: number): DieSkin => ({ id, name, family: 'tribe', plus: true, face, seat });
const pair = (id: PairDieId, name: string, colours: string, face: number, seat: number): DieSkin => ({
  id,
  name,
  family: 'pair',
  plus: true,
  colours,
  face,
  seat,
});

/** Every die, in Customize's order. Faces and seats are Milo's (fx/dice.html, wild.html, tribal.html, pairs.html). */
export const DICE: readonly DieSkin[] = [
  calm('standard', 'Standard', 14, 1),
  calm('obsidian', 'Obsidian', 20, 2),
  calm('bone', 'Bone', 9, 4),
  calm('brass', 'Brass', 17, 3),
  calm('marble', 'Marble', 11, 5),
  calm('neon', 'Neon', 19, 6),
  calm('nixie', 'Nixie', 7, 1),
  calm('flap', 'Split-flap', 16, 2),
  loud('molten', 'Molten', 20, 6),
  loud('void', 'Void', 17, 1),
  loud('storm', 'Storm', 19, 3),
  loud('prism', 'Prism', 14, 2),
  loud('slime', 'Slime', 11, 5),
  loud('mech', 'Mech', 18, 4),
  loud('idol', 'Idol', 20, 4),
  loud('gremlin', 'Gremlin', 13, 2),
  tribe('angel', 'Angel', 20, 3),
  tribe('vampire', 'Vampire', 13, 6),
  tribe('dragon', 'Dragon', 19, 1),
  tribe('elf', 'Elf', 17, 5),
  tribe('goblin', 'Goblin', 11, 4),
  tribe('zombie', 'Zombie', 9, 2),
  tribe('merfolk', 'Merfolk', 16, 3),
  tribe('dinosaur', 'Dinosaur', 18, 4),
  pair('pair-wu', 'Fliers', 'White–Blue', 17, 3),
  pair('pair-ub', 'Mill', 'Blue–Black', 12, 1),
  pair('pair-br', 'Sacrifice', 'Black–Red', 19, 6),
  pair('pair-rg', 'Stompy', 'Red–Green', 8, 4),
  pair('pair-gw', 'Tokens', 'Green–White', 15, 5),
  pair('pair-wb', 'Lifedrain', 'White–Black', 20, 2),
  pair('pair-ur', 'Spells', 'Blue–Red', 14, 3),
  pair('pair-bg', 'Graveyard', 'Black–Green', 6, 5),
  pair('pair-rw', 'Equipment', 'Red–White', 18, 6),
  pair('pair-gu', 'Counters', 'Green–Blue', 11, 1),
];

/** Customize's groups of dice, in order */
export const DIE_GROUPS: readonly { title: string; dice: readonly DieSkin[] }[] = [
  { title: 'Dice', dice: DICE.filter((d) => d.family === 'calm' || d.family === 'loud') },
  { title: 'Tribes', dice: DICE.filter((d) => d.family === 'tribe') },
  { title: 'Colour pairs', dice: DICE.filter((d) => d.family === 'pair') },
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

/** Whether a die needs Pod Pal Plus to pick: every die but the calm eight */
export function isPlusDie(id: string | null | undefined): boolean {
  return dieSkin(id).plus;
}

/**
 * Whether a player may pick this die: the calm ones always; any other with Plus, or when it's
 * the one they already have.
 */
export function canPickDie(id: DieId, player: { hasPlus: boolean; current?: string | null }): boolean {
  return !isPlusDie(id) || player.hasPlus || dieOf(player.current) === id;
}
