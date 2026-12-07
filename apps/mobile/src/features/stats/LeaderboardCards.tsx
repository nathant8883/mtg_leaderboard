import type { DeckLeaderboardEntry, PlayerLeaderboardEntry } from '@podpal/api-client';
import { deckStandings, playerStandings, winRateOf } from '@podpal/core';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { ListLoading, LoadFailed } from '@/features/stats/LoadFailed';
import { useEloSeries } from '@/features/stats/meData';
import { makeStyles } from '@/theme';
import { ArtThumb, Avatar, avatarSrc, Button, DeckGrid, DeckTile, Elo, EmptyState, Group, Row, Sparkline, Text, WinLossBar } from '@/ui';

const newGame = { pathname: '/tracker', params: { mode: 'new' } } as const;

interface ListProps<T> {
  entries: T[] | undefined;
  loading: boolean;
  /** The request failed: with nothing from before, the list offers to ask again. */
  failed: boolean;
  onRetry: () => void;
}

/** The pod's standings: ranked players as rows, and those yet to rank as a strip of faces under them. */
export function PlayerStandingsList({ entries, loading, failed, onRetry, season, myId }: ListProps<PlayerLeaderboardEntry> & { season: string; myId?: string }) {
  const styles = useStyles();
  const players = entries ?? [];
  const { ranked, provisional } = playerStandings(players);
  const series = useEloSeries(
    ranked.map(({ entry }) => entry.player_id),
    season,
  );
  // On a row too narrow for both, the name keeps its room and the sparkline goes
  const [narrow, setNarrow] = useState(false);

  if (loading && players.length === 0) return <ListLoading style={styles.state} />;
  if (players.length === 0 && failed) return <LoadFailed onRetry={onRetry} style={styles.state} />;
  if (players.length === 0) {
    return (
      <EmptyState icon="d20" title="No games yet" style={styles.state}>
        <Button size="s" href={newGame}>
          New game
        </Button>
      </EmptyState>
    );
  }

  return (
    <View onLayout={(event) => setNarrow(event.nativeEvent.layout.width < 300)}>
      {ranked.length > 0 && (
        <Group>
          {ranked.map(({ rank, entry }) => (
            <Row
              key={entry.player_id}
              minHeight={68}
              rank={rank}
              leading={<Avatar name={entry.player_name} src={avatarSrc(entry.custom_avatar, entry.picture)} me={entry.player_id === myId} decorative />}
              trailing={
                <>
                  {!narrow && <Sparkline values={series[entry.player_id] ?? []} />}
                  <Elo style={styles.elo} value={entry.elo != null ? Math.round(entry.elo) : '—'} delta={entry.elo_change != null ? Math.round(entry.elo_change) : null} />
                </>
              }
              accessibilityLabel={`${rank}, ${entry.player_name}, ${entry.elo ?? 'no'} Elo, ${entry.wins} wins, ${entry.losses} losses`}
              href={{ pathname: '/players/[playerId]', params: { playerId: entry.player_id } }}
            >
              <Text variant="title" numberOfLines={1}>
                {entry.player_name}
              </Text>
              <WinLossBar wins={entry.wins} losses={entry.losses} style={styles.bar} />
            </Row>
          ))}
        </Group>
      )}

      {provisional.length > 0 && (
        <View style={styles.prov}>
          {provisional.map((group) => (
            <View key={group.played} style={styles.provGroup}>
              <View style={styles.provFaces}>
                {group.entries.map((entry) => (
                  <Pressable
                    key={entry.player_id}
                    style={styles.provFace}
                    accessibilityRole="link"
                    accessibilityLabel={entry.player_name}
                    hitSlop={8}
                    onPress={() => router.push({ pathname: '/players/[playerId]', params: { playerId: entry.player_id } })}
                  >
                    <Avatar name={entry.player_name} src={avatarSrc(entry.custom_avatar, entry.picture)} size="s" decorative />
                  </Pressable>
                ))}
              </View>
              <View style={styles.provDots} accessible accessibilityRole="image" accessibilityLabel={`${group.played} of ${group.needed} games`}>
                {Array.from({ length: group.needed }, (_, index) => (
                  <View key={index} style={[styles.provDot, index < group.played && styles.provDotOn]} />
                ))}
              </View>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

/** The pod's decks by win rate, as tiles: place, owner, win rate and record. */
export function DeckStandingsGrid({ entries, loading, failed, onRetry }: ListProps<DeckLeaderboardEntry>) {
  const styles = useStyles();
  const decks = entries ?? [];

  if (loading && decks.length === 0) return <ListLoading style={styles.state} />;
  if (decks.length === 0 && failed) return <LoadFailed onRetry={onRetry} style={styles.state} />;
  if (decks.length === 0) {
    return (
      <EmptyState icon="deck" title="No games yet" style={styles.state}>
        <Button size="s" href={newGame}>
          New game
        </Button>
      </EmptyState>
    );
  }

  return (
    <DeckGrid>
      {deckStandings(decks).map(({ place, entry }) => (
        <DeckTile
          key={entry.deck_id}
          name={entry.deck_name}
          sub={entry.player_name}
          art={entry.commander_image_url}
          colors={entry.colors}
          commander={entry.commander}
          winRate={winRateOf(entry.wins, entry.games_played)}
          wins={entry.wins}
          losses={entry.losses}
          place={place ?? undefined}
          href={{ pathname: '/deck/[deckId]', params: { deckId: entry.deck_id } }}
        />
      ))}
    </DeckGrid>
  );
}

// ---------------------------------------------------------------------------
// The rows today's home screen still draws its top three with, until it has its podium
// ---------------------------------------------------------------------------

/** Elos of ranked players */
export function rankedElos(players: PlayerLeaderboardEntry[]): number[] {
  return players.filter((p) => p.ranked && p.elo).map((p) => p.elo as number);
}

/** A top player as a row: rank, face, name, record, Elo and last change */
export function TopPlayerRow({ player, rank, onPress }: { player: PlayerLeaderboardEntry; rank: number; elos?: number[]; onPress: () => void }) {
  return (
    <Row
      rank={rank}
      leading={<Avatar name={player.player_name} src={avatarSrc(player.custom_avatar, player.picture)} decorative />}
      title={player.player_name}
      sub={`${player.wins}–${player.losses}`}
      trailing={<Elo value={player.elo != null ? Math.round(player.elo) : '—'} delta={player.elo_change != null ? Math.round(player.elo_change) : null} />}
      onPress={onPress}
    />
  );
}

/** A top deck as a row: rank, art, name, owner, win rate with its record */
export function TopDeckRow({ deck, rank, onPress }: { deck: DeckLeaderboardEntry; rank: number; onPress: () => void }) {
  const rate = winRateOf(deck.wins, deck.games_played);
  return (
    <Row
      rank={rank}
      card
      leading={<ArtThumb src={deck.commander_image_url} />}
      title={deck.deck_name}
      sub={deck.player_name}
      trailing={<Elo value={rate != null ? `${Math.round(rate)}%` : '—'} />}
      value={`${deck.wins}–${deck.losses}`}
      onPress={onPress}
    />
  );
}

const useStyles = makeStyles(({ colors, radius, space }) => ({
  state: { marginTop: space[10] },
  elo: { width: 56 },
  bar: { width: 120, maxWidth: '100%', marginTop: space[2] },
  // The players yet to rank
  prov: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space[6], rowGap: space[2], minHeight: 60, padding: space[1], opacity: 0.7 },
  provGroup: { flexDirection: 'row', alignItems: 'center' },
  provFaces: { flexDirection: 'row', gap: 2 },
  provFace: { borderRadius: radius.full },
  // Games played of the games it takes to rank
  provDots: { flexDirection: 'row', gap: space[1], marginLeft: 18 },
  provDot: { width: 8, height: 8, borderRadius: radius.full, borderWidth: 1.5, borderColor: colors.lineStrong },
  provDotOn: { backgroundColor: colors.textTertiary, borderColor: colors.textTertiary },
}));
