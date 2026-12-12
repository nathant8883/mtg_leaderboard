import { matchesDeleteMatch, matchesGetMatch, type MatchResponse } from '@podpal/api-client';
import { matchesGetMatchQueryKey, podsGetUserPodsOptions } from '@podpal/api-client/query';
import { formatGameLength, gameDateFigure, gamePlacings, gameStory, gameTurns, gameWinner } from '@podpal/core';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';

import { useHiddenByDelete } from '@/features/admin/pendingDeletes';
import { apiErrorMessage } from '@/features/manage/apiError';
import { usePullToRefresh } from '@/features/stats/usePullToRefresh';
import { useAuth } from '@/lib/auth/AuthProvider';
import { makeStyles, useTheme } from '@/theme';
import {
  ArtHero,
  ArtThumb,
  Button,
  Elo,
  EmptyState,
  type Figure,
  Figures,
  GameStory,
  Group,
  Icon,
  IconButton,
  Loading,
  Row,
  Screen,
  Section,
  Sheet,
  SheetActions,
  showToast,
  Text,
  TopBar,
} from '@/ui';

function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace('/games');
}

/** The game, or null when the server says there is no such game (or that the address is not a game's). */
async function loadGame(matchId: string, signal: AbortSignal): Promise<MatchResponse | null> {
  const { data, error, response } = await matchesGetMatch({ path: { match_id: matchId }, signal });
  if (data) return data;
  if (response && (response.status === 404 || response.status === 422)) return null;
  throw error ?? new Error('Game did not load');
}

/** A game: who won with what, when and how long, the placings with Elo, and how it went. */
export default function GameScreen() {
  const { matchId } = useLocalSearchParams<{ matchId: string }>();
  const game = useQuery({
    queryKey: matchesGetMatchQueryKey({ path: { match_id: matchId } }),
    queryFn: ({ signal }) => loadGame(matchId, signal),
  });
  const { refreshing, onRefresh } = usePullToRefresh([game]);
  const styles = useStyles();

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      {game.data ? (
        <GamePage match={game.data} refreshing={refreshing} onRefresh={onRefresh} />
      ) : (
        <Screen>
          <TopBar onBack={goBack} />
          {game.isPending ? (
            <Loading />
          ) : game.isError ? (
            <EmptyState icon="dice" title="Game didn't load" style={styles.empty}>
              <Button size="s" onPress={() => void game.refetch()}>
                Try again
              </Button>
            </EmptyState>
          ) : (
            <EmptyState icon="dice" title="Game not found" style={styles.empty}>
              <Button size="s" onPress={() => router.replace('/games')}>
                Games
              </Button>
            </EmptyState>
          )}
        </Screen>
      )}
    </>
  );
}

function GamePage({ match, refreshing, onRefresh }: { match: MatchResponse; refreshing: boolean; onRefresh: () => void }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { player } = useAuth();
  const queryClient = useQueryClient();
  const [menuOpen, setMenuOpen] = useState(false);
  // Which face of the sheet is up; it keeps its face while it slides away
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const today = useMemo(() => new Date(), []);

  // Deleted from Edit game: there is nothing left to show
  const deleted = useHiddenByDelete()('game', match.id);
  const myPods = useQuery(podsGetUserPodsOptions());
  useEffect(() => {
    if (deleted) goBack();
  }, [deleted]);

  // Editing and deleting a game are a superuser's or its pod's admin's
  const canManage = Boolean(player?.is_superuser) || Boolean(match.pod_id && myPods.data?.some((pod) => pod.id === match.pod_id && pod.is_admin));

  const winner = gameWinner(match);
  const placings = gamePlacings(match);
  const story = gameStory(match);
  const turns = gameTurns(match);
  const date = gameDateFigure(match.match_date, today);
  const length = formatGameLength(match.duration_seconds);

  const figures: Figure[] = [
    ...(date ? [{ key: 'date', value: date.value, label: date.label }] : []),
    ...(length ? [{ key: 'length', value: length, label: 'Length' }] : []),
    { key: 'players', value: match.players.length, label: 'Players' },
  ];

  const openMenu = () => {
    setConfirming(false);
    setMenuOpen(true);
  };

  const deleteGame = async () => {
    setDeleting(true);
    try {
      await matchesDeleteMatch({ path: { match_id: match.id }, throwOnError: true });
      setMenuOpen(false);
      showToast('Game deleted');
      router.replace('/games');
      queryClient.removeQueries({ queryKey: matchesGetMatchQueryKey({ path: { match_id: match.id } }) });
      void queryClient.invalidateQueries();
    } catch (err) {
      showToast(apiErrorMessage(err, 'Could not delete the game'));
      setDeleting(false);
    }
  };

  return (
    <Screen edges={['left', 'right']} refreshing={refreshing} onRefresh={onRefresh}>
      <ArtHero
        art={winner?.commander_image_url}
        onBack={goBack}
        actions={canManage ? <IconButton icon="more" label="More" variant="scrim" onPress={openMenu} /> : undefined}
        kicker={
          winner ? (
            <View accessible accessibilityRole="image" accessibilityLabel="Winner">
              <Icon name="crown" size={22} color={colors.accent} />
            </View>
          ) : undefined
        }
        title={winner?.player_name ?? 'Game'}
        sub={winner?.deck_name}
      />

      <Figures style={styles.figures} items={figures} columns={3} />

      <Section style={styles.placings}>
        <Group>
          {placings.map(({ seat, place }) => (
            <Row
              key={`${seat.player_id}-${seat.deck_id}`}
              href={{ pathname: '/players/[playerId]', params: { playerId: seat.player_id } }}
              rank={place ?? undefined}
              rankVariant="place"
              leading={
                <>
                  {place == null ? <View style={styles.noPlace} /> : null}
                  <ArtThumb src={seat.commander_image_url} />
                </>
              }
              title={seat.player_name}
              sub={seat.deck_name}
              trailing={seat.elo_after != null ? <Elo value={seat.elo_after} delta={seat.elo_change} size="m" /> : undefined}
            />
          ))}
        </Group>
      </Section>

      {turns.length > 0 ? (
        <Section title="Turns">
          {turns.map(({ seat, time, turns: count, share }, i) => (
            <View
              key={`${seat.player_id}-${seat.deck_id}`}
              style={[styles.turnRow, i > 0 && styles.turnDivided]}
              accessible
              accessibilityLabel={`${seat.player_name}, ${time}, ${count}`}
            >
              <Text variant="body" style={styles.turnName} numberOfLines={1}>
                {seat.player_name}
              </Text>
              <View style={styles.turnTrack}>
                <View style={[styles.turnBar, { width: `${share * 100}%` }]} />
              </View>
              <View style={styles.turnFigures}>
                <Text variant="statS">{time}</Text>
                <Text variant="caption" color="textSecondary">
                  {count}
                </Text>
              </View>
            </View>
          ))}
        </Section>
      ) : null}

      {story.length > 0 ? (
        <Section title="How it went">
          <GameStory steps={story} />
        </Section>
      ) : null}

      <Sheet open={menuOpen} onClose={() => setMenuOpen(false)} title={confirming ? 'Delete this game?' : undefined} label="Game">
        {confirming ? (
          <SheetActions stacked>
            <Button variant="danger" block onPress={() => void deleteGame()} loading={deleting}>
              Delete game
            </Button>
            <Button variant="secondary" block onPress={() => setMenuOpen(false)} disabled={deleting}>
              Cancel
            </Button>
          </SheetActions>
        ) : (
          <Group plain>
            <Row
              flush
              plain
              leading={<Icon name="edit" size={20} />}
              title="Edit"
              onPress={() => {
                setMenuOpen(false);
                router.push({ pathname: '/admin/game/[matchId]', params: { matchId: match.id } });
              }}
            />
            <Row flush plain leading={<Icon name="close" size={20} />} title="Delete" onPress={() => setConfirming(true)} />
          </Group>
        )}
      </Sheet>

    </Screen>
  );
}

const useStyles = makeStyles(({ colors, space }) => ({
  empty: { marginTop: space[4] },
  // Turns: name, a bar against the longest, the time over the turns. Every bar the same colour: nobody is ranked
  turnRow: { flexDirection: 'row', alignItems: 'center', gap: space[4], paddingVertical: space[3] },
  turnDivided: { borderTopWidth: 1, borderTopColor: colors.lineSubtle },
  turnName: { width: 84 },
  turnTrack: { flex: 1, height: 8, borderRadius: 4, backgroundColor: colors.bgRaised, overflow: 'hidden' },
  turnBar: { height: 8, borderRadius: 4, backgroundColor: colors.textTertiary },
  turnFigures: { alignItems: 'flex-end', minWidth: 64 },
  figures: { marginTop: 18 },
  placings: { marginTop: 24 },
  // Where the place numeral would be, for a player whose place was not recorded
  noPlace: { width: 22 },
}));
