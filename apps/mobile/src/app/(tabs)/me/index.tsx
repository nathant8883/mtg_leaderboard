import type { PlayerDeckStats } from '@podpal/api-client';
import { decksGetDeckMatchCountsOptions, decksGetPendingDecksOptions, playersGetPlayerDetailOptions } from '@podpal/api-client/query';
import { profileFigures, winRateOf } from '@podpal/core';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { SeasonSelector } from '@/components/display/SeasonSelector';
import { DeckSheet, type EditableDeck } from '@/features/manage/decks/DeckForm';
import { PendingDecks } from '@/features/manage/decks/PendingDecks';
import { invalidateEndpoints } from '@/features/manage/queries';
import { ProfileBadges } from '@/features/stats/Badges';
import { useAllTimeElo, useBadges, useBrackets, useCurrentPod } from '@/features/stats/meData';
import { ProfileGames } from '@/features/stats/ProfileGames';
import { ProfileRivals } from '@/features/stats/ProfileRivals';
import { RecapPrompt } from '@/features/stats/RecapView';
import { useSeason } from '@/features/stats/season';
import { usePullToRefresh } from '@/features/stats/usePullToRefresh';
import { useAuth } from '@/lib/auth/AuthProvider';
import { makeStyles } from '@/theme';
import { AddDeckTile, ArtThumb, Avatar, avatarSrc, Chip, DeckGrid, DeckTile, Figures, Group, IconButton, Row, Screen, Segmented, Sheet, Text, TopBar } from '@/ui';

const TABS = [
  { value: 'decks', label: 'Decks' },
  { value: 'games', label: 'Games' },
  { value: 'rivals', label: 'Rivals' },
] as const;
type Tab = (typeof TABS)[number]['value'];

/** What the address says to add a deck: `/me?deck=new`. Any other value is a deck of yours to edit. */
const NEW_DECK = 'new';

function asDeck(stats: PlayerDeckStats): EditableDeck {
  return {
    id: stats.deck_id,
    name: stats.deck_name,
    commander: stats.commander,
    commander_image_url: stats.commander_image_url,
    colors: stats.colors,
    disabled: stats.disabled,
  };
}

/** Your own profile, the Me tab: your figures, your badges, then your decks, games and rivals. */
export default function MeScreen() {
  const styles = useStyles();
  const { player } = useAuth();
  const params = useLocalSearchParams<{ tab?: string; deck?: string }>();
  const tab: Tab = params.tab === 'games' || params.tab === 'rivals' ? params.tab : 'decks';
  const deckParam = params.deck || null;
  const { seasonParam } = useSeason();
  const { podId, pod } = useCurrentPod();
  const [managing, setManaging] = useState(false);

  const playerId = player?.id ?? '';
  const detail = useQuery({
    ...playersGetPlayerDetailOptions({ path: { player_id: playerId }, query: { season: seasonParam } }),
    enabled: !!playerId,
    // A season switch refreshes in place instead of blanking the figures
    placeholderData: (previous) => previous,
  });
  const pending = useQuery(decksGetPendingDecksOptions());
  // Games each deck has ever played: the figures on the page are the season's
  const everPlayed = useQuery(decksGetDeckMatchCountsOptions());
  const { queries: badgeQueries } = useBadges(playerId);
  // The tabs keep their own lists: a pull reads them again too
  const queryClient = useQueryClient();
  const lists = {
    refetch: () => invalidateEndpoints(queryClient, ['matchesGetAllMatches', 'podDynamicsGetHeadToHeadMatchups', 'decklistsGetBracket']),
  };
  const { refreshing, onRefresh } = usePullToRefresh([detail, pending, everPlayed, ...badgeQueries, lists]);

  // Outside a season the figures are all time, and so is the Elo
  const seasonal = detail.data?.season != null;
  const allTimeElo = useAllTimeElo(playerId, !!detail.data && !seasonal && !!podId);

  const decks = useMemo(() => {
    const waiting = new Set((pending.data ?? []).map((deck) => deck.id));
    return (detail.data?.decks ?? []).filter((deck) => !waiting.has(deck.deck_id));
  }, [detail.data, pending.data]);
  const listed = useMemo(() => decks.filter((deck) => deck.has_deck_stats).map((deck) => deck.deck_id), [decks]);
  const brackets = useBrackets(listed);

  // The deck sheet is opened by the address: ?deck=new adds, ?deck=<id> edits one of yours
  const editingStats = deckParam && deckParam !== NEW_DECK ? (decks.find((deck) => deck.deck_id === deckParam) ?? null) : null;
  const editing = useMemo(() => (editingStats ? asDeck(editingStats) : null), [editingStats]);
  const sheetOpen = deckParam === NEW_DECK || editing != null;
  const unknownDeck = deckParam != null && deckParam !== NEW_DECK && detail.isSuccess && !detail.isPlaceholderData && editing == null;

  const openDeck = (deck: string | undefined) => router.setParams({ deck });

  // A deck that is not yours, or is gone: just the profile
  useEffect(() => {
    if (unknownDeck) router.setParams({ deck: undefined });
  }, [unknownDeck]);

  if (!player) return null;

  const name = detail.data?.player_name ?? player.name;
  const photo = avatarSrc(detail.data?.custom_avatar ?? player.custom_avatar, detail.data?.picture ?? player.picture);
  const figures = profileFigures(
    detail.data ? { elo: seasonal ? detail.data.season_elo : allTimeElo, wins: detail.data.wins, games: detail.data.total_games } : {},
  );

  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh}>
      <Stack.Screen options={{ headerShown: false }} />
      <TopBar leading={<SeasonSelector />} actions={<IconButton icon="sliders" label="Settings" variant="plain" href="/me/settings" />} />

      <View style={styles.identity}>
        <Pressable accessibilityRole="button" accessibilityLabel="Edit profile" onPress={() => router.push('/me/profile')} style={styles.face}>
          <Avatar name={name} src={photo} size="l" me decorative />
        </Pressable>
        <View style={styles.words}>
          <Text variant="displayL" accessibilityRole="header" numberOfLines={1}>
            {name}
          </Text>
          {pod && (
            <Text variant="bodyS" color="textSecondary" numberOfLines={1} style={styles.pod}>
              {pod.name}
            </Text>
          )}
        </View>
      </View>

      <Figures style={styles.figures} items={figures.map((figure) => ({ key: figure.key, value: figure.value, label: figure.label }))} />

      <ProfileBadges playerId={playerId} style={styles.badges} />

      <Segmented
        style={styles.tabs}
        kind="tabs"
        label="Show"
        options={TABS}
        value={tab}
        onChange={(next) => router.setParams({ tab: next === 'decks' ? undefined : next })}
      />

      <View style={styles.panel}>
        {tab === 'decks' && (
          <>
            <PendingDecks decks={pending.data ?? []} style={styles.pending} />
            <DeckGrid>
              {decks.map((deck) => (
                <View key={deck.deck_id}>
                  <DeckTile
                    large
                    name={deck.deck_name}
                    sub={deck.commander}
                    art={deck.commander_image_url}
                    colors={deck.colors}
                    commander={deck.commander}
                    winRate={winRateOf(deck.wins, deck.games_played)}
                    wins={deck.wins}
                    losses={deck.losses}
                    bracket={brackets[deck.deck_id]}
                    style={deck.disabled ? styles.disabled : undefined}
                    href={{ pathname: '/deck/[deckId]', params: { deckId: deck.deck_id } }}
                  />
                  {deck.disabled && (
                    <View style={styles.disabledChip} pointerEvents="none">
                      <Chip>Disabled</Chip>
                    </View>
                  )}
                </View>
              ))}
              <AddDeckTile onPress={() => openDeck(NEW_DECK)} />
            </DeckGrid>
            {decks.length > 0 && (
              <Group style={styles.manage}>
                <Row plain title="Edit decks" chevron onPress={() => setManaging(true)} />
              </Group>
            )}
          </>
        )}
        {tab === 'games' && <ProfileGames playerId={playerId} />}
        {tab === 'rivals' && <ProfileRivals playerId={playerId} playerName={name} playerPhoto={photo} />}
      </View>

      <Sheet open={managing} onClose={() => setManaging(false)} title="Decks">
        <Group plain>
          {decks.map((deck) => (
            <Row
              key={deck.deck_id}
              card
              flush
              leading={<ArtThumb src={deck.commander_image_url} />}
              title={deck.deck_name}
              sub={deck.commander}
              value={deck.disabled ? 'Disabled' : undefined}
              chevron
              onPress={() => {
                // The list gives way to the deck's sheet
                setManaging(false);
                openDeck(deck.deck_id);
              }}
            />
          ))}
        </Group>
      </Sheet>

      <DeckSheet
        open={sheetOpen}
        deck={editing}
        gamesPlayed={editing && everPlayed.data ? (everPlayed.data[editing.id] ?? 0) : undefined}
        onClose={() => openDeck(undefined)}
      />

      <RecapPrompt />
    </Screen>
  );
}

const useStyles = makeStyles(({ radius, space }) => ({
  identity: { flexDirection: 'row', alignItems: 'center', gap: space[4], marginTop: space[2] },
  face: { borderRadius: radius.full },
  words: { flex: 1, minWidth: 0 },
  pod: { marginTop: 2 },
  figures: { marginTop: space[5] },
  badges: { marginTop: space[6] },
  tabs: { marginTop: 26 },
  panel: { marginTop: 14 },
  pending: { marginTop: 0, marginBottom: space[6] },
  disabled: { opacity: 0.55 },
  disabledChip: { position: 'absolute', top: space[2], left: space[2] },
  manage: { marginTop: space[4] },
}));
