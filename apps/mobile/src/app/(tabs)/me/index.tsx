import type { PlayerDeckStats } from '@podpal/api-client';
import { decksGetDeckMatchCountsOptions, decksGetPendingDecksOptions, playersGetPlayerDetailOptions } from '@podpal/api-client/query';
import { profileFavorites, profileFigures, winRateOf } from '@podpal/core';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo } from 'react';
import { View } from 'react-native';

import { SeasonSelector } from '@/features/stats/SeasonSelector';
import { DeckSheet, type EditableDeck } from '@/features/manage/decks/DeckForm';
import { PendingDecks } from '@/features/manage/decks/PendingDecks';
import { invalidateEndpoints } from '@/features/manage/queries';
import { ProfileBadges } from '@/features/stats/Badges';
import { FavoriteFigures } from '@/features/stats/FavoriteFigures';
import { useAllTimeElo, useBadges, useCurrentPod, useDeckPowers } from '@/features/stats/meData';
import { ProfileGames } from '@/features/stats/ProfileGames';
import { ProfileRivals } from '@/features/stats/ProfileRivals';
import { ProfileStyle } from '@/features/stats/ProfileStyle';
import { RecapPrompt } from '@/features/stats/RecapView';
import { useSeason } from '@/features/stats/season';
import { usePullToRefresh } from '@/features/stats/usePullToRefresh';
import { useAuth } from '@/lib/auth/AuthProvider';
import { makeStyles } from '@/theme';
import { AddDeckTile, Avatar, avatarSrc, DeckGrid, DeckTile, Figures, IconButton, Press, Screen, Segmented, Text, TopBar } from '@/ui';

const TABS = [
  { value: 'decks', label: 'Decks' },
  { value: 'games', label: 'Games' },
  { value: 'rivals', label: 'Rivals' },
  { value: 'style', label: 'Style' },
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

/**
 * Your own profile, the Me tab: your figures, your badges, then your decks, games and rivals.
 * With no pod there are no seasons, games, rivals or style to show (each is the pod's): your
 * all-time figures, badges and decks.
 */
export default function MeScreen() {
  const styles = useStyles();
  const { player } = useAuth();
  const params = useLocalSearchParams<{ tab?: string; deck?: string }>();
  const { podId, pod } = useCurrentPod();
  const tab: Tab = podId && (params.tab === 'games' || params.tab === 'rivals' || params.tab === 'style') ? params.tab : 'decks';
  const deckParam = params.deck || null;
  const { seasonParam: chosenSeason } = useSeason();
  const seasonParam = podId ? chosenSeason : 'all';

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
    refetch: () => invalidateEndpoints(queryClient, ['matchesGetAllMatches', 'podDynamicsGetHeadToHeadMatchups', 'powerGetPowerRankings']),
  };
  const { refreshing, onRefresh } = usePullToRefresh([detail, pending, everPlayed, ...badgeQueries, lists]);

  // Outside a season the figures are all time, and so is the Elo
  const seasonal = detail.data?.season != null;
  const allTimeElo = useAllTimeElo(playerId, !!detail.data && !seasonal && !!podId);

  const decks = useMemo(() => {
    const waiting = new Set((pending.data ?? []).map((deck) => deck.id));
    return (detail.data?.decks ?? []).filter((deck) => !waiting.has(deck.deck_id));
  }, [detail.data, pending.data]);
  const powers = useDeckPowers();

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
  // Elo is the pod's
  const figures = profileFigures(
    detail.data ? { elo: seasonal ? detail.data.season_elo : allTimeElo, wins: detail.data.wins, games: detail.data.total_games } : {},
  ).filter((figure) => podId || figure.key !== 'elo');
  const favorites = profileFavorites({ color: detail.data?.favorite_single_color, identity: detail.data?.favorite_color_combo });

  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh}>
      <Stack.Screen options={{ headerShown: false }} />
      <TopBar leading={podId ? <SeasonSelector /> : null} actions={<IconButton icon="sliders" label="Settings" variant="plain" href="/me/settings" />} />

      <View style={styles.identity}>
        <Press role="button" label="Edit profile" href="/me/profile" scale={0.98} style={styles.face}>
          <Avatar name={name} src={photo} size="l" me decorative />
        </Press>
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
      {favorites.length > 0 && <FavoriteFigures style={styles.favorites} favorites={favorites} />}

      <ProfileBadges playerId={playerId} style={styles.badges} />

      {podId ? (
        <Segmented
          style={styles.tabs}
          kind="tabs"
          label="Show"
          options={TABS}
          value={tab}
          onChange={(next) => router.setParams({ tab: next === 'decks' ? undefined : next })}
        />
      ) : null}

      <View style={[styles.panel, !podId && styles.tabs]}>
        {tab === 'decks' && (
          <>
            <AddDeckTile bar onPress={() => openDeck(NEW_DECK)} style={styles.addDeck} />
            <PendingDecks decks={pending.data ?? []} style={styles.pending} />
            <DeckGrid>
              {decks.map((deck) => (
                <DeckTile
                  key={deck.deck_id}
                  large
                  name={deck.deck_name}
                  sub={deck.commander}
                  art={deck.commander_image_url}
                  colors={deck.colors}
                  commander={deck.commander}
                  winRate={winRateOf(deck.wins, deck.games_played)}
                  wins={deck.wins}
                  losses={deck.losses}
                  power={powers[deck.deck_id]}
                  off={deck.disabled ? 'Disabled' : null}
                  href={{ pathname: '/deck/[deckId]', params: { deckId: deck.deck_id } }}
                  corner={<IconButton icon="edit" label={`Edit ${deck.deck_name}`} variant="scrim" size={32} iconSize={16} onPress={() => openDeck(deck.deck_id)} />}
                />
              ))}
            </DeckGrid>
          </>
        )}
        {tab === 'games' && <ProfileGames playerId={playerId} />}
        {tab === 'rivals' && <ProfileRivals playerId={playerId} playerName={name} playerPhoto={photo} />}
        {tab === 'style' && <ProfileStyle playerId={playerId} onCommanders={() => router.setParams({ tab: undefined })} style={styles.styleTab} />}
      </View>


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
  styleTab: { marginTop: 20 },
  identity: { flexDirection: 'row', alignItems: 'center', gap: space[4], marginTop: space[2] },
  face: { borderRadius: radius.full },
  words: { flex: 1, minWidth: 0 },
  pod: { marginTop: 2 },
  figures: { marginTop: space[5] },
  favorites: { marginTop: space[4] },
  badges: { marginTop: space[6] },
  tabs: { marginTop: 26 },
  panel: { marginTop: 14 },
  addDeck: { marginBottom: space[4] },
  pending: { marginTop: 0, marginBottom: space[6] },
}));
