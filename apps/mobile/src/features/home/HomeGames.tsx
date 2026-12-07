import type { MatchResponse } from '@podpal/api-client';
import { homeGameRow, type QueuedMatch } from '@podpal/core';
import type { Href } from 'expo-router';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { makeStyles, useTheme } from '@/theme';
import { ArtThumb, Group, Icon, Row, Section, Text } from '@/ui';

interface GameLineProps {
  art: string | null | undefined;
  winner: string;
  deck: string | null | undefined;
  /** The first line at the end: the day, or that the game has not synced. */
  day: string;
  unsynced?: boolean;
  players: number;
  href?: Href;
  onPress?: () => void;
  testID?: string;
}

function GameLine({ art, winner, deck, day, unsynced = false, players, href, onPress, testID }: GameLineProps) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <Row
      minHeight={56}
      leading={<ArtThumb src={art} />}
      trailing={
        <View style={styles.trail}>
          <Text variant="caption" color={unsynced ? 'signalWarn' : 'textTertiary'} tabular>
            {day}
          </Text>
          <View style={styles.count}>
            <Icon name="users" size={12} color={colors.textTertiary} />
            <Text variant="caption" color="textTertiary" tabular>
              {players}
            </Text>
          </View>
        </View>
      }
      accessibilityLabel={[`${winner} won`, deck, day, `${players} players`].filter(Boolean).join(', ')}
      href={href}
      onPress={onPress}
      testID={testID}
    >
      <View style={styles.title}>
        <Icon name="crown" size={14} color={colors.accent} />
        <Text variant="title" numberOfLines={1} style={styles.winner}>
          {winner}
        </Text>
      </View>
      {deck ? (
        <Text variant="bodyS" color="textSecondary" numberOfLines={1}>
          {deck}
        </Text>
      ) : null}
    </Row>
  );
}

export interface HomeGamesProps {
  /** The games for the rows, newest first. */
  games: readonly MatchResponse[];
  /** Games saved on this device that have not reached the server; they lead the list. */
  unsynced: readonly QueuedMatch[];
  /** Opens the list of games waiting to sync. */
  onUnsynced: () => void;
  /** Deck art by deck id, for unsynced games (the queue keeps names only). */
  artByDeck?: ReadonlyMap<string, string>;
  style?: StyleProp<ViewStyle>;
}

/** Games: one row each, the winner and their deck, the day and how many played; and the way to the list. */
export function HomeGames({ games, unsynced, onUnsynced, artByDeck, style }: HomeGamesProps) {
  if (games.length === 0 && unsynced.length === 0) return null;
  const waiting = [...unsynced].sort((a, b) => b.metadata.queuedAt - a.metadata.queuedAt);
  return (
    <Section style={style} title="Games" link={{ href: '/games', accessibilityLabel: 'Games' }}>
      <Group>
        {waiting.map((game) => {
          const { winner_player_id, winner_deck_id, player_deck_pairs } = game.matchData;
          return (
            <GameLine
              key={game.id}
              art={artByDeck?.get(winner_deck_id)}
              winner={game.metadata.playerSnapshots.find((player) => player.id === winner_player_id)?.name ?? ''}
              deck={game.metadata.deckSnapshots.find((deck) => deck.id === winner_deck_id)?.name}
              day="Unsynced"
              unsynced
              players={player_deck_pairs.length}
              onPress={onUnsynced}
              testID="home-unsynced"
            />
          );
        })}
        {games.map((game) => {
          const row = homeGameRow(game);
          return (
            <GameLine
              key={row.id ?? `${game.match_date}-${row.winner?.player_id}`}
              art={row.winner?.commander_image_url}
              winner={row.winner?.player_name ?? ''}
              deck={row.winner?.deck_name}
              day={row.day}
              players={row.players}
              href={row.id ? { pathname: '/games/[matchId]', params: { matchId: row.id } } : undefined}
            />
          );
        })}
      </Group>
    </Section>
  );
}

const useStyles = makeStyles(({ space }) => ({
  title: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  winner: { flexShrink: 1 },
  trail: { alignItems: 'flex-end', gap: space[1] },
  count: { flexDirection: 'row', alignItems: 'center', gap: 3 },
}));
