/**
 * The same room on both sides: the larger of the left and right safe-area insets. A phone that keeps one
 * side clear (a camera, a hinge or the system bars along one edge) would otherwise push every page off
 * the middle while the play disc, centred on the screen, stays put.
 */
export function evenSides(insets: { left: number; right: number }): { left: number; right: number } {
  const side = Math.max(insets.left, insets.right);
  return { left: side, right: side };
}
