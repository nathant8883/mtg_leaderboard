/**
 * The pod page and All pods, the same on the website and the phones: their tabs, who may do what
 * to a pod and the people in it, and what each list holds.
 */
import { countLabel } from './admin';
import { canManagePodMember } from './home';

export type PodTab = 'players' | 'games' | 'decks' | 'settings';

/** The tabs on a pod's page, for whoever manages it. */
export const POD_TABS: readonly { value: PodTab; label: string }[] = [
  { value: 'players', label: 'Players' },
  { value: 'games', label: 'Games' },
  { value: 'decks', label: 'Decks' },
  { value: 'settings', label: 'Settings' },
];

export type AllPodsTab = 'pods' | 'players' | 'games' | 'decks';

export const ALL_PODS_TABS: readonly { value: AllPodsTab; label: string }[] = [
  { value: 'pods', label: 'Pods' },
  { value: 'players', label: 'Players' },
  { value: 'games', label: 'Games' },
  { value: 'decks', label: 'Decks' },
];

/** The signed-in player. */
export interface PodViewer {
  id?: string | null;
  is_superuser?: boolean | null;
}

export interface PodAccess {
  /** The tabs, Invite, the members' sheet and every setting */
  manage: boolean;
  leave: boolean;
  delete: boolean;
  /** Pod Pal Plus, New deck and Delete player */
  site: boolean;
}

/** What a player may do on a pod's page. `member` is whether they are in it. The server has the last word. */
export function podAccess(
  pod: { is_admin?: boolean | null; is_creator?: boolean | null },
  viewer: PodViewer | null | undefined,
  member: boolean,
): PodAccess {
  const site = Boolean(viewer?.is_superuser);
  const creator = Boolean(pod.is_creator);
  return { manage: site || creator || Boolean(pod.is_admin), leave: member && !creator, delete: site || creator, site };
}

/** Whether All pods is there: for a site admin, and for an admin of two pods or more. */
export function hasAllPods(viewer: PodViewer | null | undefined, pods: readonly { is_admin?: boolean | null; is_creator?: boolean | null }[]): boolean {
  return Boolean(viewer?.is_superuser) || pods.filter((pod) => pod.is_admin || pod.is_creator).length > 1;
}

export interface PodPageMember {
  player_id: string;
  player_name: string;
  custom_avatar?: string | null;
  picture?: string | null;
  is_creator?: boolean | null;
  is_admin?: boolean | null;
}

/** A player as `/admin/players` gives them. */
export interface PodPagePlayer {
  id?: string | null;
  name: string;
  custom_avatar?: string | null;
  picture?: string | null;
  is_guest?: boolean | null;
  pod_ids: readonly string[];
}

export interface PodPlayerRow {
  id: string;
  name: string;
  custom_avatar: string | null;
  picture: string | null;
  role: 'Creator' | 'Admin' | null;
  /** "6 decks · 41 games" */
  sub: string;
}

/** The Players tab: the members, the creator and the admins first, then the guests who have played in the pod by name. */
export function podPlayerRows(
  podId: string,
  members: readonly PodPageMember[],
  players: readonly PodPagePlayer[],
  decks: readonly { player_id: string }[],
  /** Games of each player in this pod, by id */
  games: Readonly<Record<string, number>>,
): { members: PodPlayerRow[]; guests: PodPlayerRow[] } {
  const deckCount = new Map<string, number>();
  for (const deck of decks) deckCount.set(deck.player_id, (deckCount.get(deck.player_id) ?? 0) + 1);
  const sub = (id: string) => `${countLabel(deckCount.get(id) ?? 0, 'deck')} · ${countLabel(games[id] ?? 0, 'game')}`;
  const rank = (member: PodPageMember) => (member.is_creator ? 0 : member.is_admin ? 1 : 2);
  const inPod = new Set(members.map((member) => member.player_id));
  return {
    members: [...members]
      .sort((a, b) => rank(a) - rank(b))
      .map((member) => ({
        id: member.player_id,
        name: member.player_name,
        custom_avatar: member.custom_avatar ?? null,
        picture: member.picture ?? null,
        role: member.is_creator ? 'Creator' : member.is_admin ? 'Admin' : null,
        sub: sub(member.player_id),
      })),
    guests: players
      .filter((player) => player.is_guest && player.id && !inPod.has(player.id) && player.pod_ids.includes(podId))
      .map((player) => ({
        id: player.id!,
        name: player.name,
        custom_avatar: player.custom_avatar ?? null,
        picture: player.picture ?? null,
        role: null,
        sub: `${countLabel(games[player.id!] ?? 0, 'game')}`,
      }))
      .sort((a, b) => a.name.localeCompare(b.name)),
  };
}

/** The decks of a pod's members. */
export function podDecks<D extends { player_id: string }>(decks: readonly D[], members: readonly { player_id: string }[]): D[] {
  const owners = new Set(members.map((member) => member.player_id));
  return decks.filter((deck) => owners.has(deck.player_id));
}

/** Whether the player's sheet has the Admin switch and Remove from pod: not for yourself, the creator, or a guest (who is no member). */
export function canChangeMember(member: PodPageMember | null | undefined, viewer: PodViewer | null | undefined, access: PodAccess): boolean {
  return member != null && canManagePodMember(member, viewer?.id, access.manage);
}

/** The pod a player lands on once they are out of `goneId`: the next of theirs, or null for Everyone. */
export function podAfter<P extends { id?: string | null }>(pods: readonly P[], goneId: string): P | null {
  return pods.find((pod) => pod.id && pod.id !== goneId) ?? null;
}
