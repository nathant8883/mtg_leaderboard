/** The rows a recorded game is drawn as: on the games list, and under "Games" on home. */
import type { MatchResponse } from '@podpal/api-client';
import {
  formatGameLength,
  gameArts,
  gameDayLabel,
  gameWinner,
  monthDay,
  parseDay,
  type Game,
  type QueueStatus,
} from '@podpal/core';
import { ActivityIndicator, View } from 'react-native';

import type { MatchExtras } from '@/features/stats/useMatchEnrichment';
import { makeStyles, useTheme } from '@/theme';
import { Art, ArtThumb, Group, Icon, Row, Text } from '@/ui';

/** A game at a glance: the winner's commander wide and in colour, the rest of the table beside it. */
export function GameThumb({ arts }: { arts: readonly (string | null)[] }) {
  const styles = useStyles();
  return (
    <View style={styles.thumb} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {arts.map((src, index) => (
        <Art key={index} src={src} muted={index > 0} style={index === 0 ? styles.thumbFirst : styles.thumbRest} />
      ))}
    </View>
  );
}

/** A game on the games list: the table's art, who won with what, the day and the length. */
export function GameRow({ game, today }: { game: Game; today: Date }) {
  const styles = useStyles();
  const winner = gameWinner(game);
  const length = formatGameLength(game.duration_seconds);
  return (
    <Row
      href={game.id ? { pathname: '/games/[matchId]', params: { matchId: game.id } } : undefined}
      leading={<GameThumb arts={gameArts(game)} />}
      title={winner?.player_name}
      sub={winner?.deck_name ?? undefined}
      trailing={
        <View style={styles.when}>
          <Text style={styles.whenDay}>{gameDayLabel(game.match_date, today)}</Text>
          {length ? (
            <Text variant="caption" color="textTertiary" tabular>
              {length}
            </Text>
          ) : null}
        </View>
      }
    />
  );
}

/** A game on home: the winner's art, the crown and their name, the deck, the date and the table size. */
export function GameSummaryRow({ game, onPress }: { game: Game; onPress?: () => void }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const winner = gameWinner(game);
  const day = parseDay(game.match_date);
  return (
    <Row
      minHeight={56}
      onPress={onPress}
      href={!onPress && game.id ? { pathname: '/games/[matchId]', params: { matchId: game.id } } : undefined}
      leading={<ArtThumb src={winner?.commander_image_url} />}
      trailing={
        <View style={styles.met}>
          {day ? (
            <Text variant="caption" color="textTertiary" tabular>
              {monthDay(day)}
            </Text>
          ) : null}
          <View style={styles.metPlayers} accessible accessibilityLabel={`${game.players.length} players`}>
            <Icon name="users" size={12} color={colors.textTertiary} />
            <Text variant="caption" color="textTertiary" tabular>
              {game.players.length}
            </Text>
          </View>
        </View>
      }
    >
      <View style={styles.winner}>
        <Icon name="crown" size={14} color={colors.accent} />
        <Text variant="title" numberOfLines={1} style={styles.shrink}>
          {winner?.player_name}
        </Text>
      </View>
      {winner?.deck_name ? (
        <Text variant="bodyS" color="textSecondary" numberOfLines={1}>
          {winner.deck_name}
        </Text>
      ) : null}
    </Row>
  );
}

const SYNC_STATE: Record<QueueStatus, string> = {
  pending: 'Waiting to sync',
  syncing: 'Syncing',
  error: 'Not synced',
};

export interface WaitingGame {
  id: string;
  winnerName: string;
  deckName: string;
  /** Where the queue has got to with it. A game with no status reads as waiting. */
  status?: QueueStatus;
}

/** A game still on this device: who won with what, and where its sync stands. Pressing it opens the sync list. */
export function WaitingGameRow({ game, onOpen }: { game: WaitingGame; onOpen: () => void }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const status = game.status ?? 'pending';
  return (
    <Row
      onPress={onOpen}
      leading={
        <View style={styles.waiting}>
          {status === 'syncing' ? <ActivityIndicator color={colors.textSecondary} /> : <Icon name="timer" size={20} color={colors.textSecondary} />}
        </View>
      }
      title={game.winnerName}
      sub={game.deckName}
      trailing={
        <Text variant="caption" color={status === 'error' ? 'signalWarn' : 'textSecondary'}>
          {SYNC_STATE[status]}
        </Text>
      }
    />
  );
}

/**
 * A recent game as home lists it today: one summary row in a panel of its own. Home's rebuild
 * lists `GameSummaryRow`s in a `Group` instead.
 */
export function MatchCard({ match, onPress }: { match: MatchResponse; extras?: MatchExtras; onPress: () => void }) {
  return (
    <Group>
      <GameSummaryRow game={match} onPress={onPress} />
    </Group>
  );
}

const useStyles = makeStyles(({ colors, space, type }) => ({
  thumb: { flexDirection: 'row', gap: 2, width: 64, height: 44, borderRadius: 6, overflow: 'hidden', flexShrink: 0 },
  thumbFirst: { flex: 2 },
  thumbRest: { flex: 1 },
  when: { alignItems: 'flex-end', flexShrink: 0 },
  whenDay: { fontFamily: type.title.fontFamily, fontSize: 13, lineHeight: 18, color: colors.textSecondary, fontVariant: ['tabular-nums'] },
  winner: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  shrink: { flexShrink: 1 },
  met: { alignItems: 'flex-end', gap: space[1], flexShrink: 0 },
  metPlayers: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  waiting: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 64,
    height: 44,
    borderRadius: 6,
    backgroundColor: colors.bgRaised,
    flexShrink: 0,
  },
}));
