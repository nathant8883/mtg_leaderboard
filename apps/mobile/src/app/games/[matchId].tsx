import { matchesDeleteMatch, matchesGetMatch, matchesUpdateMatch, type MatchResponse, type UpdateMatchRequest } from '@podpal/api-client';
import { matchesGetMatchQueryKey } from '@podpal/api-client/query';
import { formatGameLength, gameDateFigure, gamePlacings, gameStory, gameWinner } from '@podpal/core';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { ConfirmButtons, LoadingBlock } from '@/features/events/parts';
import { apiErrorMessage } from '@/features/manage/apiError';
import { GameEditSheet } from '@/features/stats/GameEditSheet';
import { usePullToRefresh } from '@/features/stats/usePullToRefresh';
import { useAuth } from '@/lib/auth/AuthProvider';
import { makeStyles, useTheme } from '@/theme';
import {
  ArtHero,
  ArtThumb,
  Button,
  Elo,
  EmptyState,
  Figures,
  GameStory,
  Group,
  Icon,
  IconButton,
  Row,
  Screen,
  Section,
  Sheet,
  showToast,
  TopBar,
  type Figure,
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
            <LoadingBlock />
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
  const [editing, setEditing] = useState(false);
  const today = useMemo(() => new Date(), []);

  // Editing and deleting a game are an admin's
  const canManage = Boolean(player?.is_superuser);

  const winner = gameWinner(match);
  const placings = gamePlacings(match);
  const story = gameStory(match);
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

  const saveEdit = async (edit: UpdateMatchRequest) => {
    if (Object.keys(edit).length === 0) {
      setEditing(false);
      return;
    }
    try {
      const { data } = await matchesUpdateMatch({ path: { match_id: match.id }, body: edit, throwOnError: true });
      setEditing(false);
      showToast('Game updated');
      // A game's players, decks and winner reach every list, rating and figure
      await queryClient.invalidateQueries();
      queryClient.setQueryData(matchesGetMatchQueryKey({ path: { match_id: match.id } }), data);
    } catch (err) {
      throw new Error(apiErrorMessage(err, 'Could not save the game'));
    }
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
              trailing={seat.elo_after != null ? <Elo value={Math.round(seat.elo_after)} delta={seat.elo_change != null ? Math.round(seat.elo_change) : null} size="m" /> : undefined}
            />
          ))}
        </Group>
      </Section>

      {story.length > 0 ? (
        <Section title="How it went">
          <GameStory steps={story} />
        </Section>
      ) : null}

      <Sheet open={menuOpen} onClose={() => setMenuOpen(false)} title={confirming ? 'Delete this game?' : undefined} label="Game">
        {confirming ? (
          <ConfirmButtons>
            <Button variant="danger" block onPress={() => void deleteGame()} loading={deleting}>
              Delete game
            </Button>
            <Button variant="secondary" block onPress={() => setMenuOpen(false)} disabled={deleting}>
              Cancel
            </Button>
          </ConfirmButtons>
        ) : (
          <Group plain>
            <Row
              flush
              plain
              leading={<Icon name="edit" size={20} />}
              title="Edit"
              onPress={() => {
                setMenuOpen(false);
                setEditing(true);
              }}
            />
            <Row flush plain leading={<Icon name="close" size={20} />} title="Delete" onPress={() => setConfirming(true)} />
          </Group>
        )}
      </Sheet>

      {editing ? <GameEditSheet match={match} onClose={() => setEditing(false)} onSubmit={saveEdit} /> : null}
    </Screen>
  );
}

const useStyles = makeStyles(({ space }) => ({
  empty: { marginTop: space[4] },
  figures: { marginTop: 18 },
  placings: { marginTop: 24 },
  // Where the place numeral would be, for a player whose place was not recorded
  noPlace: { width: 22 },
}));
