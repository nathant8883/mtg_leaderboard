/**
 * How PodPal works ends in Join for a player with no pod: it goes back to Everyone, which then puts
 * the focus in its invite code field. One ask, taken once.
 */
let asked = false;

export function askInviteFocus() {
  asked = true;
}

export function takeInviteFocus(): boolean {
  const was = asked;
  asked = false;
  return was;
}
