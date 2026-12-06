import { seasonBadgeRarity, seasonBadgeTitle, seasonName, seasonTag, sortBadges } from '@podpal/core';

import type { SeasonBadgeRef } from '../services/api';
import { Chip, Icon } from '../ui';

interface SeasonBadgeChipsProps {
  badges?: SeasonBadgeRef[];
  /** Max chips before collapsing into "+N" */
  max?: number;
  className?: string;
}

/** Season badges in a line of small chips: the placing's gem (a bolt for peak Elo) and the season, "S1". */
function SeasonBadgeChips({ badges, max = 2, className = '' }: SeasonBadgeChipsProps) {
  if (!badges || badges.length === 0) return null;

  const sorted = sortBadges(badges);
  const shown = sorted.slice(0, max);
  const hidden = sorted.length - shown.length;

  return (
    <span className={`inline-flex items-center gap-1 flex-wrap ${className}`}>
      {shown.map((badge) => {
        const rarity = seasonBadgeRarity(badge);
        const name = `${seasonName(badge.season)}, ${seasonBadgeTitle(badge)}`;
        return (
          <Chip
            key={`${badge.season}-${badge.award_type}-${badge.placement}`}
            gem={rarity ?? undefined}
            title={name}
            aria-label={name}
            role="img"
            className="h-5 gap-1 px-1.5 type-caption font-semibold"
          >
            {rarity ? null : <Icon name="bolt" size={12} />}
            {seasonTag(badge.season)}
          </Chip>
        );
      })}
      {hidden > 0 && (
        <span className="type-caption font-semibold text-text-tertiary" title={`${hidden} more season badges`}>
          +{hidden}
        </span>
      )}
    </span>
  );
}

export default SeasonBadgeChips;
