/**
 * The admin area's data, kept while you move between its pages (the shell remounts a page on
 * every path, so it lives here and not in a component): what the pages load, the filters each
 * tab was left on, and the deletes waiting for Undo. AdminLayout sends the waiting deletes and
 * forgets the rest when you leave the admin area.
 */
import { mergeGames, reachesBefore, type AdminGame, type AdminGameFilter } from '@podpal/core';
import { useEffect, useMemo, useSyncExternalStore } from 'react';

import { apiDetail } from '../../components/home/apiDetail';
import { adminApi, deckApi, matchApi, podApi, type AdminDeck, type AdminPlayer, type AdminTotals, type DeckMatchCounts, type Pod, type PodMember } from '../../services/api';
import { dismissToast, showToast } from '../../ui';

/** A recorded game as the admin screens read it. */
export type AdminMatch = AdminGame & { id: string };

/** What the admin pages load, each when a page first needs it. */
export interface AdminData {
  /** The pods I am an admin of: every pod for a superuser */
  pods?: Pod[];
  /** My pods' games, newest first, back to the first day asked for (see `coverGames`) */
  games?: AdminMatch[];
  /** All-time counts of each deck, player and pod */
  totals?: AdminTotals;
  /** My pods' members' decks, the retired ones too */
  decks?: AdminDeck[];
  counts?: DeckMatchCounts;
  /** My pods' members and the guests who have played in them */
  players?: AdminPlayer[];
  /** Each of my pods' members, by pod id */
  members?: Record<string, PodMember[]>;
}

export type AdminKey = keyof AdminData;

export type DeleteKind = 'game' | 'deck' | 'player' | 'pod';

/** What each tab was left on, so coming back from an edit page finds it as it was. */
export interface AdminView {
  query: string;
  gameFilter: AdminGameFilter;
  /** A player's id, or "all" */
  deckOwner: string;
}

interface AdminState {
  data: AdminData;
  failed: ReadonlySet<AdminKey>;
  /** `${kind}:${id}` of what is deleted and waiting for Undo: lists leave it out. */
  hidden: ReadonlySet<string>;
  view: AdminView;
}

const FRESH: AdminState = { data: {}, failed: new Set(), hidden: new Set(), view: { query: '', gameFilter: 'all', deckOwner: 'all' } };

let state: AdminState = FRESH;
const listeners = new Set<() => void>();
/** What has been asked for since the area was opened */
const asked = new Set<AdminKey>();
/** Bumped on reset: answers to an older visit are dropped */
let visit = 0;
/** Bumped on each load of a key */
const asks: Partial<Record<AdminKey, number>> = {};

function set(change: (now: AdminState) => AdminState) {
  state = change(state);
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const PAGE = 200;
/** How long a delete waits for Undo: as long as its toast is up. */
const HOLD_MS = 5000;

/** How far back the games are loaded: a first day, null for all of them, undefined before any are */
let gamesFrom: string | null | undefined;

/** A pod's games back to `start` (or all of them), a page at a time. */
async function podGames(podId: string, start: string | null): Promise<AdminMatch[]> {
  const games: AdminMatch[] = [];
  for (let skip = 0; ; skip += PAGE) {
    const page = (await matchApi.getByPod(podId, PAGE, skip)) as unknown as AdminMatch[];
    games.push(...page);
    if (page.length < PAGE || reachesBefore(page, start)) return games;
  }
}

async function myPods(): Promise<Pod[]> {
  return (await adminApi.pods()).filter((pod) => pod.id);
}

const FETCH: { [K in AdminKey]: () => Promise<AdminData[K]> } = {
  pods: () => adminApi.pods(),
  games: async () => {
    const start = gamesFrom ?? null;
    return mergeGames(await Promise.all((await myPods()).map((pod) => podGames(pod.id!, start))));
  },
  totals: () => adminApi.totals(),
  decks: () => adminApi.decks(),
  counts: () => deckApi.getMatchCounts(),
  players: () => adminApi.players(),
  members: async () => {
    const pods = await myPods();
    const answers = await Promise.all(pods.map((pod) => podApi.getMembers(pod.id!)));
    return Object.fromEntries(pods.map((pod, index) => [pod.id!, answers[index]]));
  },
};

/** Loads again. */
function reload(keys: readonly AdminKey[]) {
  const mine = visit;
  for (const key of keys) {
    // Games load only once a first day is chosen (coverGames)
    if (key === 'games' && gamesFrom === undefined) continue;
    asked.add(key);
    // Only the latest ask of a key is kept: an older answer that comes later is dropped
    const ask = (asks[key] = (asks[key] ?? 0) + 1);
    set((now) => {
      if (!now.failed.has(key)) return now;
      const failed = new Set(now.failed);
      failed.delete(key);
      return { ...now, failed };
    });
    (FETCH[key]() as Promise<unknown>)
      .then((value) => {
        if (mine === visit && asks[key] === ask) set((now) => ({ ...now, data: { ...now.data, [key]: value } }));
      })
      .catch((error) => {
        console.error(`Error loading admin ${key}:`, error);
        if (mine === visit && asks[key] === ask) set((now) => ({ ...now, failed: new Set(now.failed).add(key) }));
      });
  }
}

/**
 * Has the games loaded back to `start` (a `YYYY-MM-DD` day), or all of them for null. Games
 * already loaded from that far back or further are kept; a choice further back loads afresh.
 */
function coverGames(start: string | null) {
  const covered = asked.has('games') && gamesFrom !== undefined && (gamesFrom === null || (start != null && gamesFrom <= start));
  if (covered) return;
  gamesFrom = start;
  set((now) => ({ ...now, data: { ...now.data, games: undefined } }));
  reload(['games']);
}

/** Loads what has not been asked for yet. */
function need(keys: readonly AdminKey[]) {
  const missing = keys.filter((key) => !asked.has(key));
  if (missing.length) reload(missing);
}

/** Changes what is loaded in place, after a save. */
function patch(change: (now: AdminData) => AdminData) {
  set((now) => ({ ...now, data: change(now.data) }));
}

function setView(change: (now: AdminView) => AdminView) {
  set((now) => ({ ...now, view: change(now.view) }));
}

function unhide(key: string) {
  set((now) => {
    const hidden = new Set(now.hidden);
    hidden.delete(key);
    return { ...now, hidden };
  });
}

const DELETED: Record<DeleteKind, { done: string; failed: string; key: AdminKey }> = {
  game: { done: 'Game deleted', failed: "Couldn't delete the game", key: 'games' },
  deck: { done: 'Deck deleted', failed: "Couldn't delete the deck", key: 'decks' },
  player: { done: 'Player deleted', failed: "Couldn't delete the player", key: 'players' },
  pod: { done: 'Pod deleted', failed: "Couldn't delete the pod", key: 'pods' },
};

interface Pending {
  timer: ReturnType<typeof setTimeout>;
  commit: () => void;
}

const pending = new Map<string, Pending>();

/**
 * Deletes with an Undo toast and no question first. The request waits until the toast goes;
 * Undo takes it back; leaving the admin area sends it at once. `after` runs once it is done.
 */
function remove(kind: DeleteKind, id: string, run: () => Promise<unknown>, after?: () => void) {
  const key = `${kind}:${id}`;
  if (pending.has(key)) return;
  set((now) => ({ ...now, hidden: new Set(now.hidden).add(key) }));
  const commit = () => {
    pending.delete(key);
    run()
      .then(() => {
        const list = DELETED[kind].key;
        patch((now) => ({ ...now, [list]: (now[list] as { id?: string }[] | undefined)?.filter((item) => item.id !== id) }));
        unhide(key);
        if (kind === 'game') {
          reload(['totals', 'counts']);
          window.dispatchEvent(new CustomEvent('refreshMatches'));
        }
        after?.();
      })
      .catch((error) => {
        console.error(`Error deleting ${kind}:`, error);
        showToast(apiDetail(error) ?? DELETED[kind].failed);
        unhide(key);
      });
  };
  const timer = setTimeout(commit, HOLD_MS);
  pending.set(key, { timer, commit });
  showToast(DELETED[kind].done, {
    id: key,
    duration: HOLD_MS,
    actionLabel: 'Undo',
    onAction: () => {
      clearTimeout(timer);
      pending.delete(key);
      unhide(key);
    },
  });
}

/** Sends every delete still waiting for its toast to go. */
export function flushAdminDeletes() {
  for (const [key, held] of [...pending]) {
    clearTimeout(held.timer);
    dismissToast(key);
    held.commit();
  }
}

/** Forgets what was loaded: the next visit loads afresh. */
export function resetAdmin() {
  visit += 1;
  asked.clear();
  gamesFrom = undefined;
  // What is still being deleted stays hidden until its answer comes
  set((now) => ({ ...FRESH, hidden: now.hidden }));
}

export interface AdminStore extends AdminState {
  need: typeof need;
  coverGames: typeof coverGames;
  reload: typeof reload;
  patch: typeof patch;
  remove: typeof remove;
  setView: typeof setView;
}

/** The admin area's data. `keys` are loaded on first use. */
export function useAdmin(keys: readonly AdminKey[] = []): AdminStore {
  const now = useSyncExternalStore(subscribe, () => state);
  const wanted = keys.join(',');
  useEffect(() => {
    if (wanted) need(wanted.split(',') as AdminKey[]);
  }, [wanted]);
  return useMemo(() => ({ ...now, need, coverGames, reload, patch, remove, setView }), [now]);
}

export function isHidden(hidden: ReadonlySet<string>, kind: DeleteKind, id: string | null | undefined): boolean {
  return id != null && hidden.has(`${kind}:${id}`);
}
