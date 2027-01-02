/**
 * Every address in the web app. Link through `routes`; main.tsx mounts `paths`.
 * docs/plans/2026-12-06-design-v2-app-notes/web-shell.md has the table.
 */
import { ALL_PODS_TABS, DECK_TABS, POD_TABS, type AllPodsTab, type DeckTab, type PodTab } from '@podpal/core';
import { matchPath } from 'react-router-dom';

import type { TabKey } from './ui/TabBar';

/** The patterns main.tsx mounts. */
export const paths = {
  home: '/',
  /** The current pod's page, whichever that is. */
  currentPod: '/pod',
  pod: '/pod/:podId',
  allPods: '/all-pods',
  join: '/join/:code',
  leaderboard: '/leaderboard',
  player: '/players/:playerId',
  matches: '/matches',
  match: '/matches/:matchId',
  seasons: '/seasons',
  seasonRecap: '/seasons/:season/recap',
  stats: '/stats',
  power: '/stats/power',
  deck: '/decks/:deckId',
  deckDie: '/decks/:deckId/die',
  events: '/events',
  eventCreate: '/event/create',
  event: '/event/:eventId',
  eventLive: '/event/:eventId/live',
  eventMatch: '/event/:eventId/match/:podIndex',
  nightCreate: '/events/nights/new',
  night: '/events/nights/:nightId',
  nightEdit: '/events/nights/:nightId/edit',
  linkDiscord: '/link/discord',
  me: '/me',
  settings: '/me/settings',
  customize: '/me/customize',
  matchTracker: '/match-tracker',
  learn: '/learn',
  login: '/login',
  privacy: '/privacy',
  terms: '/terms',
  adminNewGame: '/admin/games/new',
  adminGame: '/admin/games/:matchId',
  adminNewDeck: '/admin/decks/new',
  adminDeck: '/admin/decks/:deckId',
  kit: '/kit',
} as const;

/** The name of the query parameter a page keeps its tab in. */
export const TAB_PARAM = 'tab';

export const LEADERBOARD_TABS = ['players', 'decks'] as const;
export type LeaderboardTab = (typeof LEADERBOARD_TABS)[number];

export const STATS_TABS = ['trends', 'power', 'decks', 'rivals', 'insights'] as const;
export type StatsTab = (typeof STATS_TABS)[number];

export { DECK_TABS, type DeckTab };

export const POD_TAB_VALUES: readonly PodTab[] = POD_TABS.map((tab) => tab.value);
export const ALL_PODS_TAB_VALUES: readonly AllPodsTab[] = ALL_PODS_TABS.map((tab) => tab.value);

const id = (value: string | number) => encodeURIComponent(String(value));

/** The first tab of a page is its bare address; any other goes in `?tab=`. */
function withTab<T extends string>(path: string, tab: T | undefined, tabs: readonly T[]): string {
  return tab && tab !== tabs[0] ? `${path}?${TAB_PARAM}=${tab}` : path;
}

/** Builds the address of every screen. */
export const routes = {
  /** Home: the Pod tab, or Everyone for a player with no pod. */
  home: () => paths.home,
  /** A pod's page; without an id, the current pod's. */
  pod: (podId?: string, tab?: PodTab) => (podId ? withTab(`/pod/${id(podId)}`, tab, POD_TAB_VALUES) : paths.currentPod),
  /** Every pod I manage: their pods, players, games and decks. */
  allPods: (tab?: AllPodsTab) => withTab(paths.allPods, tab, ALL_PODS_TAB_VALUES),
  leaderboard: (tab?: LeaderboardTab) => withTab(paths.leaderboard, tab, LEADERBOARD_TABS),
  /** A player's page. Your own id lands on `me()`. */
  player: (playerId: string) => `/players/${id(playerId)}`,
  matches: () => paths.matches,
  match: (matchId: string) => `/matches/${id(matchId)}`,
  seasons: () => paths.seasons,
  /** A season's recap; 0 is the Founder's Season. */
  seasonRecap: (season: number) => `/seasons/${id(season)}/recap`,
  /** Stats (Pod Dynamics). */
  stats: (tab?: StatsTab) => withTab(paths.stats, tab, STATS_TABS),
  /** Stats on Power, the pod's power rankings; `deckId` is the deck they were opened from. */
  power: (deckId?: string) => (deckId ? `${paths.stats}?${TAB_PARAM}=power&deck=${id(deckId)}` : withTab(paths.stats, 'power', STATS_TABS)),
  deck: (deckId: string, tab?: DeckTab) => withTab(`/decks/${id(deckId)}`, tab, DECK_TABS),
  /** The die a deck rolls for first player, for its owner. */
  deckDie: (deckId: string) => `/decks/${id(deckId)}/die`,
  events: () => paths.events,
  eventCreate: () => paths.eventCreate,
  event: (eventId: string) => `/event/${id(eventId)}`,
  /** The public live view of an event. */
  eventLive: (eventId: string) => `/event/${id(eventId)}/live`,
  /** The tracker for one pod of an event round. */
  eventMatch: (eventId: string, podIndex: number | string) => `/event/${id(eventId)}/match/${id(podIndex)}`,
  nightCreate: () => paths.nightCreate,
  /** A game night: when, who is coming, its games and its wrap-up. */
  night: (nightId: string) => `/events/nights/${id(nightId)}`,
  nightEdit: (nightId: string) => `/events/nights/${id(nightId)}/edit`,
  /** Your own profile. */
  me: () => paths.me,
  settings: () => paths.settings,
  /** The die you roll for first player. */
  customize: () => paths.customize,
  /** The tracker: new game, seats, the live game, the winner. */
  matchTracker: () => paths.matchTracker,
  /** How PodPal works: six panels, full screen. */
  learn: () => paths.learn,
  /** The tracker in Quick Play, which needs no account. */
  quickPlay: () => `${paths.matchTracker}?mode=quick`,
  login: () => paths.login,
  privacy: () => paths.privacy,
  terms: () => paths.terms,
  /** A new game, edited as its story; `podId` is the pod it starts in. */
  adminNewGame: (podId?: string) => (podId ? `${paths.adminNewGame}?pod=${id(podId)}` : paths.adminNewGame),
  /** Editing a recorded game: its seats and how it went. `from` the game's own page, which a delete doesn't go back to. */
  adminGame: (matchId: string, from?: 'match') => `/admin/games/${id(matchId)}${from ? `?from=${from}` : ''}`,
  /** A new deck, for any player. */
  adminNewDeck: () => paths.adminNewDeck,
  adminDeck: (deckId: string) => `/admin/decks/${id(deckId)}`,
} as const;

/**
 * The tab an address asks for, or the page's first tab when it names none or one that does
 * not exist. `search` is `useLocation().search` or `useSearchParams()[0]`.
 */
export function tabFrom<T extends string>(search: string | URLSearchParams, tabs: readonly T[]): T {
  const params = typeof search === 'string' ? new URLSearchParams(search) : search;
  const wanted = params.get(TAB_PARAM);
  return tabs.find((tab) => tab === wanted) ?? tabs[0];
}

/** What the shell draws around a page: which tab is lit, and whether the bar is there at all. */
export interface ShellPlace {
  tab: TabKey | null;
  bar: boolean;
}

const SHELL: readonly (ShellPlace & { path: string })[] = [
  { path: paths.home, tab: 'pod', bar: true },
  { path: paths.currentPod, tab: 'pod', bar: true },
  { path: paths.pod, tab: 'pod', bar: true },
  { path: paths.allPods, tab: 'pod', bar: true },
  { path: paths.leaderboard, tab: 'pod', bar: true },
  { path: paths.player, tab: 'pod', bar: true },
  { path: paths.matches, tab: 'pod', bar: true },
  { path: paths.match, tab: 'pod', bar: false },
  { path: paths.seasons, tab: 'pod', bar: true },
  { path: paths.seasonRecap, tab: 'pod', bar: false },
  { path: paths.stats, tab: 'stats', bar: true },
  { path: paths.power, tab: 'stats', bar: true },
  { path: paths.deck, tab: null, bar: false },
  { path: paths.deckDie, tab: null, bar: false },
  { path: paths.events, tab: 'events', bar: true },
  { path: paths.eventCreate, tab: 'events', bar: true },
  { path: paths.event, tab: 'events', bar: true },
  { path: paths.nightCreate, tab: 'events', bar: true },
  { path: paths.night, tab: 'events', bar: true },
  { path: paths.nightEdit, tab: 'events', bar: true },
  { path: paths.linkDiscord, tab: null, bar: true },
  { path: paths.me, tab: 'me', bar: true },
  { path: paths.settings, tab: 'me', bar: true },
  { path: paths.customize, tab: 'me', bar: true },
  { path: paths.learn, tab: null, bar: false },
  { path: paths.adminNewGame, tab: 'pod', bar: false },
  { path: paths.adminGame, tab: 'pod', bar: false },
  { path: paths.adminNewDeck, tab: 'pod', bar: false },
  { path: paths.adminDeck, tab: 'pod', bar: false },
];

/** Where a path sits in the shell. A path it does not know gets the bar with nothing lit. */
export function shellPlace(pathname: string): ShellPlace {
  const found = SHELL.find(({ path }) => matchPath({ path, end: true }, pathname));
  return found ? { tab: found.tab, bar: found.bar } : { tab: null, bar: true };
}
