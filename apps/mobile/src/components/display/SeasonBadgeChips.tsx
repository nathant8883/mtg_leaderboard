import type { SeasonBadge } from '@podpal/api-client';
import { seasonBadgeRarity, seasonBadgeTitle, seasonName, seasonTag, sortBadges } from '@podpal/core';
import { View } from 'react-native';

import { makeStyles } from '@/theme';
import { Chip, Text } from '@/ui';

/** Season badges in a line of small chips: the placing's gem (a bolt for peak Elo) and the season, "S1". Extras collapse into "+N". */
export function SeasonBadgeChips({ badges, max = 2 }: { badges?: SeasonBadge[]; max?: number }) {
  const styles = useStyles();
  if (!badges || badges.length === 0) return null;

  const sorted = sortBadges(badges);
  const shown = sorted.slice(0, max);
  const hidden = sorted.length - shown.length;

  return (
    <View style={styles.row}>
      {shown.map((badge) => {
        const rarity = seasonBadgeRarity(badge);
        return (
          <Chip
            key={`${badge.season}-${badge.award_type}-${badge.placement}`}
            gem={rarity ?? undefined}
            icon={rarity ? undefined : 'bolt'}
            accessibilityLabel={`${seasonName(badge.season)}, ${seasonBadgeTitle(badge)}`}
            style={styles.chip}
          >
            {seasonTag(badge.season)}
          </Chip>
        );
      })}
      {hidden > 0 ? (
        <Text variant="caption" color="textTertiary" accessibilityLabel={`${hidden} more season badges`}>
          +{hidden}
        </Text>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles(({ space }) => ({
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: space[1] },
  chip: { height: space[5], paddingHorizontal: space[2], gap: space[1] },
}));
