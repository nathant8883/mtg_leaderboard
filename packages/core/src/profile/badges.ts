/**
 * The badge shelf on a profile and the sheet a badge opens: season placings,
 * peak Elo, deck placings and event placings as one ordered list.
 *
 * Newest first. A season's badges stay together, in the order placing, peak
 * Elo, decks (pod by pod when a player has badges from more than one); an
 * event sits where its date falls between seasons.
 */
import type { SeasonAwardType } from '../types/season';
import { ordinal, rarityForPlace, type Rarity } from '../utils/rarity';
import { seasonBadgeRarity, seasonBadgeTitle, seasonName, seasonShelfName, seasonTag } from '../utils/seasonBadges';
import { seasonEndExclusive } from '../utils/seasonCalendar';

/** The parts of a season award (`GET /seasons/awards/`) the shelf reads */
export interface BadgeSeasonAward {
  id?: string | null;
  season: number;
  award_type: SeasonAwardType;
  placement: number;
  pod_id?: string | null;
  pod_name?: string | null;
  deck_id?: string | null;
  deck_name?: string | null;
  commander?: string | null;
  commander_image_url?: string | null;
  colors?: readonly string[] | null;
  stats?: {
    games_played?: number | null;
    wins?: number | null;
    losses?: number | null;
    /** Percent, 0-100 */
    win_rate?: number | null;
    elo?: number | null;
    peak_elo?: number | null;
  } | null;
}

/** The parts of an event placement (`GET /players/{id}/event-placements`) the shelf reads */
export interface BadgeEventPlacement {
  event_id: string;
  event_name: string;
  event_type?: string | null;
  /** YYYY-MM-DD */
  event_date?: string | null;
  placement: number;
  total_points?: number | null;
  custom_image?: string | null;
  set_icon_svg_uri?: string | null;
}

export type ProfileBadgeKind = 'season' | 'peak' | 'deck' | 'event';

export interface ProfileBadgeFigure {
  key: 'record' | 'winRate' | 'elo' | 'points';
  /** "Record", "Win rate", "Elo at the end", "Points" */
  label: string;
  /** "14–9", "61%", "1021" */
  value: string;
}

export interface ProfileBadge {
  /** Stable list key */
  key: string;
  kind: ProfileBadgeKind;
  /** 1, 2 or 3. Null for peak Elo, which is not a placing. */
  place: number | null;
  /** Ring colour: 1st mythic, 2nd rare, 3rd uncommon. Null for peak Elo. */
  rarity: Rarity | null;
  /** "2nd place", "Champion", "Peak Elo", "Top deck", "1st" */
  title: string;
  /** "Season 1", "1042", the deck's name, the event's name */
  subtitle: string;
  /** The season on the coin's ribbon: "S1". Null for the Founder's Season (its ribbon carries a star) and for events, whose coin carries the place. */
  tag: string | null;
  /** From the Founder's Season: its ribbon carries a star. */
  founder: boolean;
  /** Picture that fills the coin: the commander's art for a deck, the event's own picture */
  art: string | null;
  /** Set symbol for a draft with no picture of its own */
  icon: string | null;
  /** Second line of the badge sheet: "Season 1 · Thursday Night Magic", or the event's name */
  context: string;
  /** What the badge sheet shows under the coin, where the data has it */
  figures: ProfileBadgeFigure[];
  season: number | null;
  podId: string | null;
  podName: string | null;
  deckId: string | null;
  deckName: string | null;
  commander: string | null;
  colors: string[];
  eventId: string | null;
  /** YYYY-MM-DD */
  eventDate: string | null;
}

const KIND: Record<SeasonAwardType, ProfileBadgeKind> = {
  player_placement: 'season',
  peak_elo: 'peak',
  deck_placement: 'deck',
};

/** Within a season: placing, peak Elo, decks */
const KIND_ORDER: Record<ProfileBadgeKind, number> = { season: 0, peak: 1, deck: 2, event: 3 };

function isNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function seasonFigures(award: BadgeSeasonAward): ProfileBadgeFigure[] {
  const stats = award.stats ?? {};
  const figures: ProfileBadgeFigure[] = [];

  const wins = stats.wins;
  // Peak Elo awards carry games and wins only
  const losses = isNumber(stats.losses)
    ? stats.losses
    : isNumber(stats.games_played) && isNumber(wins)
      ? stats.games_played - wins
      : null;
  if (isNumber(wins) && isNumber(losses)) {
    figures.push({ key: 'record', label: 'Record', value: `${wins}–${losses}` });
  }

  const winRate = isNumber(stats.win_rate)
    ? stats.win_rate
    : isNumber(wins) && isNumber(losses) && wins + losses > 0
      ? (wins / (wins + losses)) * 100
      : null;
  if (isNumber(winRate)) {
    figures.push({ key: 'winRate', label: 'Win rate', value: `${Math.round(winRate)}%` });
  }

  if (isNumber(stats.elo)) {
    figures.push({ key: 'elo', label: 'Elo at the end', value: String(Math.round(stats.elo)) });
  }
  return figures;
}

function seasonBadge(award: BadgeSeasonAward, index: number): ProfileBadge {
  const kind = KIND[award.award_type] ?? 'season';
  const season = seasonShelfName(award.season);
  const peak = award.stats?.peak_elo;
  const subtitle =
    kind === 'deck'
      ? award.deck_name || award.commander || season
      : kind === 'peak' && isNumber(peak)
        ? String(Math.round(peak))
        : season;
  return {
    key: award.id || `season-${award.pod_id ?? ''}-${award.season}-${award.award_type}-${award.placement}-${index}`,
    kind,
    place: kind === 'peak' ? null : award.placement,
    rarity: seasonBadgeRarity(award),
    title: seasonBadgeTitle(award),
    subtitle,
    tag: award.season === 0 ? null : seasonTag(award.season),
    founder: award.season === 0,
    art: kind === 'deck' ? award.commander_image_url || null : null,
    icon: null,
    context: [seasonName(award.season), award.pod_name].filter(Boolean).join(' · '),
    figures: seasonFigures(award),
    season: award.season,
    podId: award.pod_id ?? null,
    podName: award.pod_name ?? null,
    deckId: award.deck_id ?? null,
    deckName: award.deck_name ?? null,
    commander: award.commander ?? null,
    colors: [...(award.colors ?? [])],
    eventId: null,
    eventDate: null,
  };
}

function eventBadge(placement: BadgeEventPlacement): ProfileBadge {
  const art = placement.custom_image || null;
  return {
    key: `event-${placement.event_id}`,
    kind: 'event',
    place: placement.placement,
    rarity: rarityForPlace(placement.placement),
    title: ordinal(placement.placement),
    subtitle: placement.event_name,
    tag: null,
    founder: false,
    art,
    icon: !art && placement.event_type === 'draft' ? placement.set_icon_svg_uri || null : null,
    context: placement.event_name,
    figures: isNumber(placement.total_points)
      ? [{ key: 'points', label: 'Points', value: String(placement.total_points) }]
      : [],
    season: null,
    podId: null,
    podName: null,
    deckId: null,
    deckName: null,
    commander: null,
    colors: [],
    eventId: placement.event_id,
    eventDate: placement.event_date ? placement.event_date.slice(0, 10) : null,
  };
}

/** Where a badge falls in time, as YYYY-MM-DD: a season's awards land the day after it ends */
function when(badge: ProfileBadge): string {
  return badge.kind === 'event' ? badge.eventDate ?? '' : seasonEndExclusive(badge.season ?? 0);
}

function compare(a: ProfileBadge, b: ProfileBadge): number {
  const [whenA, whenB] = [when(a), when(b)];
  if (whenA !== whenB) return whenA < whenB ? 1 : -1;
  // An event on the day a season ends belongs to the season after it
  const [eventA, eventB] = [a.kind === 'event', b.kind === 'event'];
  if (eventA !== eventB) return eventA ? -1 : 1;
  return (
    (a.podName ?? '').localeCompare(b.podName ?? '') ||
    (a.podId ?? '').localeCompare(b.podId ?? '') ||
    KIND_ORDER[a.kind] - KIND_ORDER[b.kind] ||
    (a.place ?? 0) - (b.place ?? 0) ||
    a.subtitle.localeCompare(b.subtitle)
  );
}

export function buildBadges(
  seasonAwards: readonly BadgeSeasonAward[] | null | undefined,
  eventPlacements: readonly BadgeEventPlacement[] | null | undefined,
): ProfileBadge[] {
  return [...(seasonAwards ?? []).map(seasonBadge), ...(eventPlacements ?? []).map(eventBadge)].sort(compare);
}
