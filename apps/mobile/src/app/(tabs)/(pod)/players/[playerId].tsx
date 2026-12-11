import { playersGetPlayerDetailOptions, podDynamicsGetHeadToHeadMatchupsOptions } from '@podpal/api-client/query';
import { bestDeck, headToHead, profileFavorites, rarityForPlace, winRateOf, type MatchupTable } from '@podpal/core';
import { useQuery } from '@tanstack/react-query';
import { Redirect, Stack, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { ProfileBadges } from '@/features/stats/Badges';
import { ProfileStyle } from '@/features/stats/ProfileStyle';
import { FavoriteFigures } from '@/features/stats/FavoriteFigures';
import { SeasonSelector } from '@/features/stats/SeasonSelector';
import { useAllTimeElo, useBadges } from '@/features/stats/meData';
import { useSeason } from '@/features/stats/season';
import { usePullToRefresh } from '@/features/stats/usePullToRefresh';
import { useAuth } from '@/lib/auth/AuthProvider';
import { makeStyles } from '@/theme';
import { ArtHero, Avatar, avatarSrc, Button, DeckRail, DeckTile, EmptyState, HeadToHead, IconFigures, LoadFailed, Loading, Screen, Text } from '@/ui';

/** Another player's page: their best deck's art, their figures, you against them, their decks and badges. */
export default function PlayerScreen() {
  const styles = useStyles();
  const { playerId } = useLocalSearchParams<{ playerId: string }>();
  const { player: me } = useAuth();
  const { seasonParam } = useSeason();
  const hasPod = !!me?.current_pod_id;

  const detail = useQuery({
    ...playersGetPlayerDetailOptions({ path: { player_id: playerId }, query: { season: seasonParam } }),
    enabled: hasPod,
    // A season switch refreshes in place instead of blanking the screen
    placeholderData: (previous) => (previous?.player_id === playerId ? previous : undefined),
  });
  const loaded = detail.data?.player_id === playerId ? detail.data : null;
  const seasonal = loaded?.season != null;
  // Outside a season the figures are all time, and so is the Elo
  const allTimeElo = useAllTimeElo(playerId, !!loaded && !seasonal);

  // You against them, from the matchups Stats draws its rivals from
  const isMe = me?.id === playerId;
  const matchups = useQuery({
    ...podDynamicsGetHeadToHeadMatchupsOptions({ query: { season: seasonParam } }),
    enabled: hasPod && !!me && !isMe,
  });
  const versus = isMe ? null : headToHead(matchups.data?.matchups as MatchupTable | undefined, me?.id, playerId);
  const { queries: badgeQueries } = useBadges(playerId);
  const { refreshing, onRefresh } = usePullToRefresh([detail, matchups, ...badgeQueries]);

  // Signed in without a pod: there is nobody to look at
  if (!hasPod) return <Redirect href="/" />;

  if (!loaded) {
    return (
      <Screen>
        <Stack.Screen options={{ headerShown: false }} />
        {detail.isPending ? (
          <Loading style={styles.state} />
        ) : detail.error instanceof TypeError ? (
          <LoadFailed onRetry={() => void detail.refetch()} style={styles.state} />
        ) : (
          <EmptyState icon="profile" title="Player not found" style={styles.state}>
            <Button size="s" href="/">
              Home
            </Button>
          </EmptyState>
        )}
      </Screen>
    );
  }

  const name = loaded.player_name;
  const photo = avatarSrc(loaded.custom_avatar, loaded.picture);
  const hero = bestDeck(loaded.decks);
  const elo = seasonal ? loaded.season_elo : allTimeElo;
  const figures = [
    ...(elo != null ? [{ key: 'elo', value: Math.round(elo), word: 'Elo' }] : []),
    { key: 'wins', value: loaded.wins, word: loaded.wins === 1 ? 'win' : 'wins' },
    { key: 'games', value: loaded.total_games, word: loaded.total_games === 1 ? 'game' : 'games' },
  ];
  const favorites = profileFavorites({ color: loaded.favorite_single_color, identity: loaded.favorite_color_combo });

  return (
    <Screen edges={['left', 'right']} refreshing={refreshing} onRefresh={onRefresh}>
      <Stack.Screen options={{ headerShown: false }} />
      <ArtHero art={hero?.commander_image_url} height={190} actions={<SeasonSelector />} />

      <View style={styles.head}>
        <Avatar
          name={name}
          src={photo}
          size="l"
          ring={loaded.rank != null && loaded.rank <= 3 ? rarityForPlace(loaded.rank) : undefined}
          cutout="canvas"
          cutoutWidth={4}
          decorative
        />
        <Text variant="displayL" accessibilityRole="header" style={styles.name}>
          {name}
        </Text>
        <IconFigures style={styles.figures} items={figures} />
        {favorites.length > 0 && <FavoriteFigures style={styles.favorites} favorites={favorites} />}
      </View>

      {me && versus && (
        <View style={styles.versus}>
          <Text variant="displayS" accessibilityRole="header">
            You vs {name}
          </Text>
          <HeadToHead
            style={styles.versusBar}
            left={{ name: me.name, src: avatarSrc(me.custom_avatar, me.picture), me: true, wins: versus.mine }}
            right={{ name, src: photo, wins: versus.theirs }}
          />
        </View>
      )}

      {loaded.decks.length > 0 && (
        <DeckRail style={styles.rail}>
          {loaded.decks.map((deck) => (
            <View key={deck.deck_id} style={deck.disabled ? styles.disabled : undefined}>
              <DeckTile
                name={deck.deck_name}
                sub={deck.commander}
                art={deck.commander_image_url}
                colors={deck.colors}
                commander={deck.commander}
                winRate={winRateOf(deck.wins, deck.games_played)}
                wins={deck.wins}
                losses={deck.losses}
                href={{ pathname: '/deck/[deckId]', params: { deckId: deck.deck_id } }}
              />
            </View>
          ))}
        </DeckRail>
      )}

      <View style={styles.style}>
        <Text variant="displayS" accessibilityRole="header" style={styles.styleTitle}>
          Style
        </Text>
        <ProfileStyle playerId={loaded.player_id} playerName={name} viewerId={me?.id} />
      </View>

      <ProfileBadges playerId={loaded.player_id} />
    </Screen>
  );
}

const useStyles = makeStyles(({ space }) => ({
  state: { marginTop: space[12] + space[4] },
  head: { marginTop: -44, alignItems: 'flex-start' },
  name: { marginTop: 10 },
  figures: { marginTop: space[3] },
  favorites: { marginTop: space[4], alignSelf: 'stretch' },
  versus: { marginTop: 22 },
  versusBar: { marginTop: 34 },
  rail: { marginTop: 22 },
  style: { marginTop: 30 },
  styleTitle: { marginBottom: 12 },
  disabled: { opacity: 0.55 },
}));
