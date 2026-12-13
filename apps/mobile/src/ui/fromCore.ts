/** How the data @podpal/core builds is drawn: badges as coins, a game's steps as story items. */
import { storyLabels, type ProfileBadge, type StoryStep } from '@podpal/core';

import type { AwardCoinProps } from '@/ui/Award';
import type { StoryItemProps } from '@/ui/Story';

/**
 * The coin for a badge from `buildBadges` (@podpal/core): a season placing is a numeral (a crown
 * for the champion) with the season's tag, peak Elo is the bolt, a deck placing is a card of its
 * art, an event placing is its picture with the place as a medal.
 */
export function badgeCoinProps(badge: ProfileBadge): AwardCoinProps {
  switch (badge.kind) {
    case 'peak':
      return { tone: 'peak', icon: 'bolt', tag: badge.tag ?? undefined, founder: badge.founder };
    case 'deck':
      return { place: badge.place, tone: badge.rarity ?? undefined, art: badge.art, shape: 'card', tag: badge.tag ?? undefined, founder: badge.founder, children: badge.place };
    case 'event':
      return { place: badge.place, tone: badge.rarity ?? undefined, art: badge.art, icon: badge.art ? undefined : 'events', medal: badge.place ?? undefined };
    default:
      return {
        place: badge.place,
        tone: badge.rarity ?? undefined,
        icon: badge.place === 1 ? 'crown' : undefined,
        tag: badge.tag ?? undefined,
        founder: badge.founder,
        children: badge.place,
      };
  }
}

/** How each kind of step from `buildStory` (@podpal/core) is drawn. */
export function storyItemProps(step: StoryStep): StoryItemProps {
  const labels = storyLabels(step);
  switch (step.kind) {
    case 'first':
      return { icon: 'dice', title: labels.title, detail: labels.detail };
    case 'knockout':
      return { art: step.player.art, icon: 'skull', out: true, title: labels.title, detail: labels.detail, detailIcon: 'swords', tag: labels.tag };
    case 'scoop':
      return { art: step.player.art, icon: 'flag', out: true, title: labels.title, detail: labels.detail, detailIcon: 'flag', tag: labels.tag };
    case 'win':
      return {
        art: step.player.art,
        icon: 'crown',
        win: true,
        title: labels.title,
        detail: labels.detail,
        detailIcon: step.altWin ? 'star' : labels.detail ? 'swords' : undefined,
        tagIcon: 'crown',
      };
    default:
      // A kind this kit does not know yet: the player, greyed, with whatever words it has
      return { art: step.player.art, out: true, title: labels.title, detail: labels.detail, tag: labels.tag };
  }
}
