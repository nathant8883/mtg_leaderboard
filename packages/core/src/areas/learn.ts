// How PodPal works: six panels, each a picture, a title and one sentence (Milo's, 2026-12-19). Nathan asked
// for this one to explain; the pictures are drawn by each app, the words live here so both say the same.

export type LearnPanelKey = 'pod' | 'start' | 'track' | 'stats' | 'power' | 'events';

export interface LearnPanel {
  key: LearnPanelKey;
  title: string;
  line: string;
}

export const LEARN_TITLE = 'How PodPal works';

export const LEARN_PANELS: readonly LearnPanel[] = [
  { key: 'pod', title: 'Your pod', line: 'The people you play with. Your games, decks and stats live here.' },
  { key: 'start', title: 'Start a game', line: "Tap the disc. Pick who's playing, their decks and starting life." },
  { key: 'track', title: 'Track it at the table', line: 'At zero, pick who knocked them out. The last one standing wins.' },
  { key: 'stats', title: 'Stats', line: 'Win rates, rivals and trends for every player and deck.' },
  { key: 'power', title: 'Power', line: 'How strong each deck is, from its list and its results.' },
  { key: 'events', title: 'Events and game nights', line: 'Plan a night or run a tournament. Games played that night count toward it.' },
];

export interface LearnCall {
  /** The gesture, on its key: "Tap ±" */
  gesture: string;
  /** What it does: "Life" */
  does: string;
  /** The centre button, keyed in the accent */
  accent?: boolean;
}

/** Panel 3's key under the sketch of the table. */
export const LEARN_TRACK_CALLS: readonly LearnCall[] = [
  { gesture: 'Tap ±', does: 'Life' },
  { gesture: 'Hold ±', does: 'Faster' },
  { gesture: 'Swipe', does: 'Commander damage' },
  { gesture: 'Centre', does: 'Menu, dice and turns', accent: true },
];
