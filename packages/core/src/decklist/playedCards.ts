/**
 * The boards that are the deck as played: the commander(s) and the main deck.
 * Maybe boards, side boards and everything else stay out, the same rule as
 * `played()` in the backend's decklist stats and bracket.
 */
export const PLAYED_BOARDS: readonly string[] = ['commander', 'mainboard'];

export function isPlayedBoard(board: string): boolean {
  return PLAYED_BOARDS.includes(board);
}

/** The cards that are played, in the order given */
export function playedCards<T extends { board: string }>(cards: readonly T[] | null | undefined): T[] {
  return (cards ?? []).filter((card) => isPlayedBoard(card.board));
}

/** How many cards a list of lines adds up to */
export function countCards(cards: readonly { quantity: number }[] | null | undefined): number {
  return (cards ?? []).reduce((sum, card) => sum + card.quantity, 0);
}
