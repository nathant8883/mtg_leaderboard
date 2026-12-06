/** Finished rounds, collapsed: each table's winner and everyone's points */
import type { EventResponse, EventRound } from '@podpal/api-client';
import { legacyColors as colors, legacyFontSizes as fontSizes, legacySpacing as spacing } from '@podpal/tokens';
import { ChevronDown, ChevronUp, Crown } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { playerName, podWinner, pointsInRound, tableLabel } from '@/features/events/eventLogic';
import { eventStyles, medalColors } from '@/features/events/parts';

export function RoundHistory({ event, rounds }: { event: EventResponse; rounds: EventRound[] }) {
  const [open, setOpen] = useState<number[]>([]);
  const toggle = (n: number) => setOpen((prev) => (prev.includes(n) ? prev.filter((r) => r !== n) : [...prev, n]));

  return (
    <View>
      {rounds.map((round, i) => {
        const expanded = open.includes(round.round_number);
        const Chevron = expanded ? ChevronUp : ChevronDown;
        return (
          <View key={round.round_number} style={i > 0 && styles.divided}>
            <Pressable
              onPress={() => toggle(round.round_number)}
              accessibilityRole="button"
              accessibilityState={{ expanded }}
              style={styles.header}
            >
              <Text style={[styles.roundName, eventStyles.grow]}>Round {round.round_number}</Text>
              <Chevron color={colors.textMuted} size={16} />
            </Pressable>
            {expanded &&
              round.pods.map((pod) => {
                const winner = podWinner(round, pod);
                return (
                  <View key={pod.pod_index} style={styles.pod}>
                    <View style={eventStyles.row}>
                      <Text style={[eventStyles.sectionLabel, eventStyles.grow]}>{tableLabel(event, pod.pod_index)}</Text>
                      {winner && (
                        <View style={styles.winner}>
                          <Crown color={medalColors.gold} size={12} />
                          <Text style={styles.winnerName}>{playerName(event, winner.playerId)}</Text>
                        </View>
                      )}
                    </View>
                    <View style={styles.results}>
                      {pod.player_ids.map((id) => {
                        const points = pointsInRound(round, id);
                        return (
                          <Text key={id} style={styles.result}>
                            {playerName(event, id)}
                            {points !== null ? <Text style={styles.points}> +{points}</Text> : null}
                          </Text>
                        );
                      })}
                    </View>
                  </View>
                );
              })}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  divided: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  header: { flexDirection: 'row', alignItems: 'center', minHeight: 44 },
  roundName: { color: colors.textBody, fontSize: fontSizes.sm, fontWeight: '600' },
  pod: { gap: spacing.xs, paddingBottom: spacing.md },
  winner: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  winnerName: { color: medalColors.gold, fontSize: fontSizes.xs },
  results: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.lg, rowGap: 2 },
  result: { color: colors.textBody, fontSize: fontSizes.xs },
  points: { color: colors.success, fontSize: 10, fontWeight: '600' },
});
