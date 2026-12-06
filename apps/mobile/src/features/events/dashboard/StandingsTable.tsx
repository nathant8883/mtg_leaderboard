/** Event standings: points, wins and kills for tournaments, W-L for drafts */
import type { EventResponse } from '@podpal/api-client';
import { legacyColors as colors, legacyFontSizes as fontSizes, legacySpacing as spacing } from '@podpal/tokens';
import { StyleSheet, Text, View } from 'react-native';

import { PlayerAvatar } from '@/components/display/PlayerAvatar';
import { RankBadge } from '@/components/display/RankBadge';
import { isDraft, playerAvatar, recordLabel, roundDelta, sortStandings } from '@/features/events/eventLogic';
import { alpha, medalColors } from '@/features/events/parts';

export function StandingsTable({
  event,
  currentPlayerId,
  showDelta = false,
  highlightWinner = false,
}: {
  event: EventResponse;
  currentPlayerId?: string;
  /** Points gained in the current round, beside the total */
  showDelta?: boolean;
  /** Gold row for the champion */
  highlightWinner?: boolean;
}) {
  const draft = isDraft(event);
  const rows = sortStandings(event.standings);

  return (
    <View>
      <View style={[styles.row, styles.header]}>
        <Text style={[styles.headText, styles.rank]}>#</Text>
        <Text style={[styles.headText, styles.grow]}>Player</Text>
        {draft ? (
          <Text style={[styles.headText, styles.num]}>W-L</Text>
        ) : (
          <>
            <Text style={[styles.headText, styles.num]}>Pts</Text>
            <Text style={[styles.headText, styles.small]}>W</Text>
            <Text style={[styles.headText, styles.small]}>K</Text>
          </>
        )}
      </View>
      {rows.map((entry, i) => {
        const rank = i + 1;
        const me = entry.player_id === currentPlayerId;
        const champion = highlightWinner && rank === 1;
        const delta = showDelta ? roundDelta(event, entry.player_id) : null;
        return (
          <View key={entry.player_id} style={[styles.row, me && styles.me, champion && styles.champion]}>
            <View style={styles.rank}>
              <RankBadge rank={rank} size={24} />
            </View>
            <View style={[styles.grow, styles.player]}>
              <PlayerAvatar name={entry.player_name} customAvatar={playerAvatar(event, entry.player_id)} size={28} />
              <Text style={[styles.name, me && styles.nameMe, champion && styles.nameChampion]} numberOfLines={1}>
                {entry.player_name}
              </Text>
            </View>
            {draft ? (
              <Text style={[styles.value, styles.num]}>{recordLabel(entry)}</Text>
            ) : (
              <>
                <Text style={[styles.value, styles.num]}>
                  {entry.total_points}
                  {delta !== null && delta > 0 ? <Text style={styles.delta}> +{delta}</Text> : null}
                </Text>
                <Text style={[styles.sub, styles.small]}>{entry.wins}</Text>
                <Text style={[styles.sub, styles.small]}>{entry.kills}</Text>
              </>
            )}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 44, paddingHorizontal: spacing.xs },
  header: { minHeight: 28, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  headText: { color: colors.textFaint, fontSize: fontSizes.xs, fontWeight: '600' },
  rank: { width: 28, alignItems: 'center' },
  grow: { flex: 1, minWidth: 0 },
  player: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  num: { width: 56, textAlign: 'right' },
  small: { width: 28, textAlign: 'right' },
  me: { backgroundColor: alpha(colors.primary, 0.1), borderLeftWidth: 2, borderLeftColor: colors.primary },
  champion: { backgroundColor: alpha(medalColors.gold, 0.06) },
  name: { flexShrink: 1, color: colors.textBody, fontSize: fontSizes.sm },
  nameMe: { color: colors.text, fontWeight: '600' },
  nameChampion: { color: medalColors.gold, fontWeight: '700' },
  value: { color: colors.text, fontSize: fontSizes.sm, fontWeight: '700', fontVariant: ['tabular-nums'] },
  delta: { color: colors.success, fontSize: 10, fontWeight: '600' },
  sub: { color: colors.textBody, fontSize: fontSizes.sm, fontVariant: ['tabular-nums'] },
});
