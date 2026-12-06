import type { SeasonBadge } from '@podpal/api-client';
import { getSeasonBadgeStyle, shortBadgeLabel, sortBadges } from '@podpal/core';
import { legacyColors as colors } from '@podpal/tokens';
import { StyleSheet, Text, View } from 'react-native';

/** Compact inline season badges ("👑 S1 #1"), collapsing extras into "+N" */
export function SeasonBadgeChips({ badges, max = 2 }: { badges?: SeasonBadge[]; max?: number }) {
  if (!badges || badges.length === 0) return null;

  const sorted = sortBadges(badges);
  const shown = sorted.slice(0, max);
  const hidden = sorted.length - shown.length;

  return (
    <View style={styles.row}>
      {shown.map((badge) => {
        const style = getSeasonBadgeStyle(badge);
        return (
          <View
            key={`${badge.season}-${badge.award_type}-${badge.placement}`}
            style={[styles.chip, { borderColor: `${style.color}55`, backgroundColor: `${style.color}14` }]}
          >
            <Text style={[styles.text, { color: style.color }]} numberOfLines={1}>
              {style.emoji} {shortBadgeLabel(badge)}
            </Text>
          </View>
        );
      })}
      {hidden > 0 && <Text style={styles.more}>+{hidden}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 4, flexWrap: 'wrap' },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 6, paddingVertical: 1 },
  text: { fontSize: 10, fontWeight: '700' },
  more: { fontSize: 10, fontWeight: '600', color: colors.textMuted },
});
