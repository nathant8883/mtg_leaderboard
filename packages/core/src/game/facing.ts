import type { Facing, MatchState } from '../types/game';

/** Every way of facing, in the order the New game screen offers them */
export const FACINGS: readonly Facing[] = ['across', 'outward', 'oneway'];

/** Across is the table the tracker has always drawn */
export const DEFAULT_FACING: Facing = 'across';

export const FACING_LABELS: Record<Facing, string> = {
  across: 'Across',
  outward: 'Outward',
  oneway: 'One way',
};

export function isFacing(value: unknown): value is Facing {
  return value === 'across' || value === 'outward' || value === 'oneway';
}

/** Any stored value as a Facing; anything unrecognised (or missing) is 'across' */
export function normalizeFacing(value: unknown): Facing {
  return isFacing(value) ? value : DEFAULT_FACING;
}

/**
 * The facing of a match. Games saved before Facing existed have no field and
 * read as 'across', which is the layout they were played in.
 */
export function getFacing(state: Pick<MatchState, 'facing'> | null | undefined): Facing {
  return normalizeFacing(state?.facing);
}

/** Record the facing chosen at setup. Returns the same state when nothing changes. */
export function setFacing<T extends Pick<MatchState, 'facing'>>(state: T, facing: Facing): T {
  return state.facing === facing ? state : { ...state, facing };
}
