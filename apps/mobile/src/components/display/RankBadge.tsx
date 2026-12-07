import { rarityForPlace } from '@podpal/core';
import { View } from 'react-native';

import { makeStyles, useTheme } from '@/theme';
import { rarityColor, Text } from '@/ui';
import { Ring } from '@/ui/internal/Ring';
import { EM_DASH } from '@/ui/internal/util';

/**
 * A place on a disc: first, second and third in mythic, rare and uncommon; a dash when
 * unranked. New screens put the place at the head of a `Row` (`rank`) or use `Rank`.
 */
export function RankBadge({ rank, size = 28 }: { rank: number | null; size?: number }) {
  const styles = useStyles();
  const { colors, radius } = useTheme();
  const placed = rank !== null && rank >= 1 && rank <= 3;

  return (
    <View
      style={[styles.badge, { width: size, height: size }, placed && { backgroundColor: rarityColor(colors, rarityForPlace(rank)) }]}
      accessible
      accessibilityLabel={rank === null ? 'Unranked' : `Place ${rank}`}
    >
      {placed ? null : <Ring color={colors.lineStrong} radius={radius.full} />}
      <Text style={[styles.number, { fontSize: size * 0.54, lineHeight: size * 0.62 }, placed ? styles.onPlace : rank === null && styles.none]}>
        {rank ?? EM_DASH}
      </Text>
    </View>
  );
}

const useStyles = makeStyles(({ colors, radius, type }) => ({
  badge: { alignItems: 'center', justifyContent: 'center', borderRadius: radius.full, backgroundColor: colors.bgRaised },
  number: { fontFamily: type.statM.fontFamily, color: colors.textSecondary, textAlign: 'center', fontVariant: ['tabular-nums'] },
  onPlace: { color: colors.textInverse },
  none: { color: colors.textTertiary },
}));
