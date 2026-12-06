/** One table of the current round: who's playing, live life totals, the result, and Play */
import type { EventPodAssignment, EventResponse, EventRound } from '@podpal/api-client';
import { legacyColors as colors, legacyFontSizes as fontSizes, legacyRadii as radii, legacySpacing as spacing } from '@podpal/tokens';
import { Crown, Heart } from 'lucide-react-native';
import { StyleSheet, Text, View } from 'react-native';

import { PlayerAvatar } from '@/components/display/PlayerAvatar';
import { Button } from '@/components/ui';
import type { PendingCompletion } from '@/features/events/completion/pendingCompletion';
import { isDraft, playerAvatar, playerName, podWinner, tableLabel } from '@/features/events/eventLogic';
import { alpha, Chip, eventStyles, medalColors, PodStatusChip } from '@/features/events/parts';
import { PillButton } from '@/features/manage/parts';

export interface PodAction {
  label: string;
  onPress: () => void;
}

export function PodCard({
  event,
  round,
  pod,
  currentPlayerId,
  action,
  pending,
  onRetryPending,
  onDismissPending,
}: {
  event: EventResponse;
  round: EventRound;
  pod: EventPodAssignment;
  currentPlayerId?: string;
  action?: PodAction | null;
  /** This device's result for the table, still on its way to the server */
  pending?: PendingCompletion;
  onRetryPending?: () => void;
  onDismissPending?: () => void;
}) {
  const mine = !!currentPlayerId && pod.player_ids.includes(currentPlayerId);
  const winner = podWinner(round, pod);
  const live = pod.match_status === 'in_progress' ? pod.live_game_state : null;
  const versus = isDraft(event) && pod.player_ids.length === 2;

  return (
    <View style={[styles.card, mine && styles.mine]}>
      <View style={eventStyles.row}>
        <Text style={[eventStyles.sectionLabel, eventStyles.grow]}>{tableLabel(event, pod.pod_index)}</Text>
        {pending ? (
          <Chip label={pending.status === 'failed' ? 'Not saved' : 'Syncing'} color={pending.status === 'failed' ? colors.danger : colors.warning} />
        ) : (
          <PodStatusChip status={pod.match_status} />
        )}
      </View>

      <View style={[styles.players, versus && styles.versus]}>
        {pod.player_ids.map((id, i) => {
          const life = live?.player_states[id];
          const out = life?.eliminated;
          return (
            <View key={id} style={[styles.player, versus && styles.versusPlayer]}>
              {versus && i === 1 && <Text style={styles.vs}>vs</Text>}
              <PlayerAvatar name={playerName(event, id)} customAvatar={playerAvatar(event, id)} size={24} />
              <Text style={[styles.name, id === currentPlayerId && styles.nameMe, out && styles.out]} numberOfLines={1}>
                {playerName(event, id)}
              </Text>
              {life && (
                <View style={styles.life}>
                  <Heart color={out ? colors.textFaint : colors.danger} size={10} />
                  <Text style={[styles.lifeText, out && styles.out]}>{life.life}</Text>
                </View>
              )}
            </View>
          );
        })}
      </View>

      {winner && (
        <View style={styles.winner}>
          <Crown color={medalColors.gold} size={14} />
          <Text style={[styles.winnerName, eventStyles.grow]} numberOfLines={1}>
            {playerName(event, winner.playerId)}
          </Text>
          {!isDraft(event) && <Text style={styles.points}>+{winner.points}</Text>}
        </View>
      )}

      {pending?.status === 'failed' && (
        <>
          {pending.lastError ? <Text style={styles.error}>{pending.lastError}</Text> : null}
          <View style={styles.actions}>
            {onRetryPending && <PillButton label="Retry" tone="primary" onPress={onRetryPending} />}
            {onDismissPending && <PillButton label="Dismiss" tone="danger" onPress={onDismissPending} />}
          </View>
        </>
      )}

      {action && <Button label={action.label} onPress={action.onPress} />}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceRaised,
  },
  mine: { borderColor: alpha(colors.primary, 0.5) },
  players: { flexDirection: 'row', flexWrap: 'wrap', rowGap: spacing.xs },
  versus: { justifyContent: 'center', alignItems: 'center' },
  player: { width: '50%', flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingRight: spacing.xs },
  versusPlayer: { width: 'auto', paddingHorizontal: spacing.xs },
  vs: { color: colors.textFaint, fontSize: fontSizes.xs, fontWeight: '700', marginRight: spacing.sm },
  name: { flexShrink: 1, color: colors.textBody, fontSize: fontSizes.sm },
  nameMe: { color: colors.text, fontWeight: '600' },
  out: { color: colors.textFaint, textDecorationLine: 'line-through' },
  life: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  lifeText: { color: colors.text, fontSize: fontSizes.xs, fontWeight: '700', fontVariant: ['tabular-nums'] },
  winner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: alpha(colors.success, 0.25),
    backgroundColor: alpha(colors.success, 0.1),
  },
  winnerName: { color: colors.success, fontSize: fontSizes.sm, fontWeight: '600' },
  points: { color: colors.success, fontSize: fontSizes.xs, opacity: 0.7 },
  error: { color: colors.danger, fontSize: fontSizes.xs },
  actions: { flexDirection: 'row', gap: spacing.sm },
});
