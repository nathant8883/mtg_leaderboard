/**
 * The pure parts of Everyone's hero: which commander art fans out behind the wizard, when an invite
 * code is whole, and the ask, from How PodPal works, to put the cursor in the invite code field.
 * No React Native here, so it runs under vitest.
 */
import { formatInviteCode, INVITE_CODE_LENGTH } from '@podpal/core';

/** The most cards in the hand behind the wizard. */
export const FAN_MAX = 4;
/** The turn between two neighbouring cards, in degrees: four cards sit at -27, -9, 9 and 27. */
export const FAN_STEP = 18;

export interface FanCard {
  src: string;
  /** Degrees, turned about a point below the hand */
  angle: number;
}

/**
 * The art of the most played commanders, top first, skipping any without art, as a hand fanned
 * evenly about the middle. Fewer commanders, fewer cards; none, an empty hand.
 */
export function fanCards(tiles: readonly { imageUrl: string | null }[], max = FAN_MAX): FanCard[] {
  const art = tiles.map((tile) => tile.imageUrl).filter((src): src is string => !!src).slice(0, max);
  const middle = (art.length - 1) / 2;
  return art.map((src, index) => ({ src, angle: (index - middle) * FAN_STEP }));
}

/** The letters and digits typed so far, without the hyphen. */
export function inviteCodeChars(code: string): string {
  return formatInviteCode(code).replace(/-/g, '');
}

/** True once every character of an invite code is in. */
export function inviteCodeReady(code: string): boolean {
  return inviteCodeChars(code).length === INVITE_CODE_LENGTH;
}

let inviteFocusAsked = false;

/** How PodPal works' Join: the invite code field takes the cursor when Everyone is next on screen. */
export function askInviteFocus(): void {
  inviteFocusAsked = true;
}

/** Everyone, on coming into view: true once for each ask. */
export function takeInviteFocus(): boolean {
  const asked = inviteFocusAsked;
  inviteFocusAsked = false;
  return asked;
}
