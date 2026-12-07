// How a picker lays its decks out

// Calculate optimal grid layout based on deck count
// Goal: fill the screen with no scrolling
// `upright` is a screen stood on its end (a short-side seat): the same grid the other way round
export function getGridLayout(deckCount: number, upright = false): { cols: number; rows: number } {
  const wide = (() => {
    if (deckCount <= 2) return { cols: 2, rows: 1 };
    if (deckCount <= 4) return { cols: 2, rows: 2 };
    if (deckCount <= 6) return { cols: 3, rows: 2 };
    if (deckCount <= 8) return { cols: 4, rows: 2 };
    if (deckCount <= 9) return { cols: 3, rows: 3 };
    if (deckCount <= 12) return { cols: 4, rows: 3 };
    // For larger counts, allow some scrolling but keep reasonable tile sizes
    return { cols: 4, rows: Math.ceil(deckCount / 4) };
  })();
  return upright ? { cols: wide.rows, rows: wide.cols } : wide;
}

/** The inline grid tracks for a picker's decks */
export function deckGridStyle(layout: { cols: number; rows: number }) {
  return {
    gridTemplateColumns: `repeat(${layout.cols}, minmax(0, 1fr))`,
    gridTemplateRows: `repeat(${layout.rows}, minmax(0, 1fr))`,
  };
}
