import type { SeasonBadgeRef } from '../types/season';
import { ordinal, rarityForPlace, type Rarity } from './rarity';

export interface SeasonBadgeStyle {
  label: string;       // "Season Champion"
  emoji: string;
  color: string;
  glow: string;
}

const PLACEMENT_COLORS = {
  1: { color: '#FFD700', glow: 'rgba(255, 215, 0, 0.5)', emoji: '👑' },
  2: { color: '#C0C0C0', glow: 'rgba(192, 192, 192, 0.4)', emoji: '🥈' },
  3: { color: '#CD7F32', glow: 'rgba(205, 127, 50, 0.4)', emoji: '🥉' },
} as const;

const PEAK_ELO_STYLE = { color: '#a78bfa', glow: 'rgba(167, 139, 250, 0.45)', emoji: '⚡' };

const ORDINAL: Record<number, string> = { 1: '1st', 2: '2nd', 3: '3rd' };

export function getSeasonBadgeStyle(badge: Pick<SeasonBadgeRef, 'award_type' | 'placement'>): SeasonBadgeStyle {
  if (badge.award_type === 'peak_elo') {
    return { label: 'Peak Elo', ...PEAK_ELO_STYLE };
  }
  const placement = PLACEMENT_COLORS[badge.placement as 1 | 2 | 3] ?? PLACEMENT_COLORS[3];
  if (badge.award_type === 'deck_placement') {
    const deckEmoji = badge.placement === 1 ? '🏆' : placement.emoji;
    return {
      label: badge.placement === 1 ? 'Top Deck' : `${ORDINAL[badge.placement] ?? `#${badge.placement}`} Deck`,
      ...placement,
      emoji: deckEmoji,
    };
  }
  return {
    label: badge.placement === 1 ? 'Season Champion' : `${ORDINAL[badge.placement] ?? `#${badge.placement}`} Place`,
    ...placement,
  };
}

/** Full season name: "Season 3", or "Founder's Season" for season 0 */
export function seasonName(season: number): string {
  return season === 0 ? "Founder's Season" : `Season ${season}`;
}

/** Compact season tag: "S3", or "Founder" for season 0 */
export function seasonShortName(season: number): string {
  return season === 0 ? 'Founder' : `S${season}`;
}

/** Short chip text, e.g. "S1 #1", "S2 Peak", "Founder #1" */
export function shortBadgeLabel(badge: SeasonBadgeRef): string {
  const tag = seasonShortName(badge.season);
  return badge.award_type === 'peak_elo' ? `${tag} Peak` : `${tag} #${badge.placement}`;
}

/** Most prestigious badges first: champion > top deck > 2nd/3rd > peak, newest season first */
export function sortBadges<T extends SeasonBadgeRef>(badges: T[]): T[] {
  const rank = (b: SeasonBadgeRef) => (b.award_type === 'peak_elo' ? 4 : b.placement);
  return [...badges].sort((a, b) => rank(a) - rank(b) || b.season - a.season);
}

// ---------------------------------------------------------------------------
// v2: badges without emoji. Ring colour comes from the placing's rarity.
// ---------------------------------------------------------------------------

/** A season's short name, for the season picker and a badge's ribbon: "S3", or "Founder's" for the Founder's Season */
export function seasonTag(season: number): string {
  return season === 0 ? "Founder's" : `S${season}`;
}

/** The season as the line under a badge: "Season 3", or "Founder's" */
export function seasonShelfName(season: number): string {
  return season === 0 ? "Founder's" : `Season ${season}`;
}

/** Badge wording: "Champion", "2nd place", "Top deck", "2nd deck", "Peak Elo" */
export function seasonBadgeTitle(badge: Pick<SeasonBadgeRef, 'award_type' | 'placement'>): string {
  if (badge.award_type === 'peak_elo') return 'Peak Elo';
  if (badge.award_type === 'deck_placement') {
    return badge.placement === 1 ? 'Top deck' : `${ordinal(badge.placement)} deck`;
  }
  return badge.placement === 1 ? 'Champion' : `${ordinal(badge.placement)} place`;
}

/** Ring colour: 1st mythic, 2nd rare, 3rd uncommon. Peak Elo is not a placing and has none. */
export function seasonBadgeRarity(badge: Pick<SeasonBadgeRef, 'award_type' | 'placement'>): Rarity | null {
  return badge.award_type === 'peak_elo' ? null : rarityForPlace(badge.placement);
}
