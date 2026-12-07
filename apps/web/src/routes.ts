/**
 * Every address in the web app. Link through `routes`; main.tsx mounts `paths`.
 * docs/plans/2026-12-06-design-v2-app-notes/web-shell.md has the table.
 */
import { matchPath } from 'react-router-dom';

import type { TabKey } from './ui/TabBar';

/** The patterns main.tsx mounts. */
export const paths = {
  home: '/',
  pod: '/pod',
  leaderboard: '/leaderboard',
  player: '/players/:playerId',
  matches: '/matches',
  match: '/matches/:matchId',
  seasons: '/seasons',
  seasonRecap: '/seasons/:season/recap',
  stats: '/stats',
  deck: '/decks/:deckId',
  events: '/events',
  eventCreate: '/event/create',
  event: '/event/:eventId',
  eventLive: '/event/:eventId/live',
  eventMatch: '/event/:eventId/match/:podIndex',
  me: '/me',
  settings: '/me/settings',
  matchTracker: '/match-tracker',
  login: '/login',
  privacy: '/privacy',
  terms: '/terms',
  admin: '/admin',
  kit: '/kit',
} as const;

/** The name of the query parameter a page keeps its tab in. */
export const TAB_PARAM = 'tab';

export const LEADERBOARD_TABS = ['players', 'decks'] as const;
export type LeaderboardTab = (typeof LEADERBOARD_TABS)[number];

export const STATS_TABS = ['trends', 'decks', 'combat', 'rivals', 'insights'] as const;
export type StatsTab = (typeof STATS_TABS)[number];

export const DECK_TABS = ['list', 'stats', 'bracket', 'history'] as const;
export type DeckTab = (typeof DECK_TABS)[number];

const id = (value: string | number) => encodeURIComponent(String(value));

/** The first tab of a page is its bare address; any other goes in `?tab=`. */
function withTab<T extends string>(path: string, tab: T | undefined, tabs: readonly T[]): string {
  return tab && tab !== tabs[0] ? `${path}?${TAB_PARAM}=${tab}` : path;
}

/** Builds the address of every screen. */
export const routes = {
  /** Home, the Pod tab. */
  home: () => paths.home,
  /** The current pod's page. */
  pod: () => paths.pod,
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
  deck: (deckId: string, tab?: DeckTab) => withTab(`/decks/${id(deckId)}`, tab, DECK_TABS),
  events: () => paths.events,
  eventCreate: () => paths.eventCreate,
  event: (eventId: string) => `/event/${id(eventId)}`,
  /** The public live view of an event. */
  eventLive: (eventId: string) => `/event/${id(eventId)}/live`,
  /** The tracker for one pod of an event round. */
  eventMatch: (eventId: string, podIndex: number | string) => `/event/${id(eventId)}/match/${id(podIndex)}`,
  /** Your own profile. */
  me: () => paths.me,
  settings: () => paths.settings,
  /** The tracker: new game, seats, the live game, the winner. */
  matchTracker: () => paths.matchTracker,
  /** The tracker in Quick Play, which needs no account. */
  quickPlay: () => `${paths.matchTracker}?mode=quick`,
  login: () => paths.login,
  privacy: () => paths.privacy,
  terms: () => paths.terms,
  admin: () => paths.admin,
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
  { path: paths.pod, tab: 'pod', bar: true },
  { path: paths.leaderboard, tab: 'pod', bar: true },
  { path: paths.player, tab: 'pod', bar: true },
  { path: paths.matches, tab: 'pod', bar: true },
  { path: paths.match, tab: 'pod', bar: false },
  { path: paths.seasons, tab: 'pod', bar: true },
  { path: paths.seasonRecap, tab: 'pod', bar: false },
  { path: paths.stats, tab: 'stats', bar: true },
  { path: paths.deck, tab: null, bar: false },
  { path: paths.events, tab: 'events', bar: true },
  { path: paths.eventCreate, tab: 'events', bar: true },
  { path: paths.event, tab: 'events', bar: true },
  { path: paths.me, tab: 'me', bar: true },
  { path: paths.settings, tab: 'me', bar: true },
  { path: paths.admin, tab: 'me', bar: true },
];

/** Where a path sits in the shell. A path it does not know gets the bar with nothing lit. */
export function shellPlace(pathname: string): ShellPlace {
  const found = SHELL.find(({ path }) => matchPath({ path, end: true }, pathname));
  return found ? { tab: found.tab, bar: found.bar } : { tab: null, bar: true };
}
