import type { HallOfFameSeason, SeasonStandingsResponse } from '@podpal/api-client';
import { seasonsGetHallOfFameOptions, seasonsGetSeasonStandingsOptions } from '@podpal/api-client/query';
import { monthLabel, seasonChampion, seasonProgress, seasonTag, type ChampionAward } from '@podpal/core';
import { nightColors } from '@podpal/tokens';
import { useQuery } from '@tanstack/react-query';
import { Redirect, router, Stack } from 'expo-router';
import { Pressable, View } from 'react-native';

import { ListLoading, LoadFailed } from '@/features/stats/LoadFailed';
import { useSeason } from '@/features/stats/season';
import { usePullToRefresh } from '@/features/stats/usePullToRefresh';
import { useAuth } from '@/lib/auth/AuthProvider';
import { makeStyles } from '@/theme';
import { Art, Avatar, avatarSrc, Button, Elo, EmptyState, Group, Icon, ManaPips, Row, Screen, Section, SectionHead, Text, TopBar } from '@/ui';

/** A night colour at an opacity: what sits over art is dark in both themes */
function veil(hex: string, opacity: number): string {
  const value = parseInt(hex.replace('#', ''), 16);
  return `rgba(${(value >> 16) & 255}, ${(value >> 8) & 255}, ${value & 255}, ${opacity})`;
}

/** A scrim over a champion's art, from the side the words are on */
const CHAMPION_SCRIM = `linear-gradient(90deg, ${veil(nightColors.bgSunken, 0.92)} 0%, ${veil(nightColors.bgSunken, 0.55)} 55%, ${veil(nightColors.bgSunken, 0.1)} 100%)`;

/** The current season: how far along it is, and who leads it. */
function CurrentSeason({ standings, myId }: { standings: SeasonStandingsResponse; myId: string | undefined }) {
  const styles = useStyles();
  const { season, players } = standings;
  const days = season.days_remaining;
  const progress = seasonProgress(season);
  return (
    <Section style={styles.current}>
      <View style={styles.line}>
        <Text variant="displayS" accessibilityRole="header" accessibilityLabel={season.label}>
          {seasonTag(season.number)}
        </Text>
        <View
          style={styles.track}
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel={season.label}
          accessibilityValue={{ min: 0, max: 100, now: Math.round(progress * 100) }}
        >
          <View style={[styles.trackFill, { width: `${progress * 100}%` }]} />
        </View>
        <Text variant="caption" color="textTertiary" tabular accessibilityLabel={`${days} ${days === 1 ? 'day' : 'days'} left`}>
          {days}d
        </Text>
      </View>
      {players.length > 0 && (
        <Group>
          {players.map((player, index) => (
            <Row
              key={player.player_id}
              rank={index + 1}
              leading={<Avatar name={player.player_name} src={avatarSrc(player.custom_avatar, player.picture)} me={player.player_id === myId} decorative />}
              title={player.player_name}
              trailing={<Elo value={player.elo != null ? Math.round(player.elo) : '—'} size="m" />}
              accessibilityLabel={`${index + 1}, ${player.player_name}, ${player.elo ?? 'no'} Elo`}
              href={{ pathname: '/players/[playerId]', params: { playerId: player.player_id } }}
            />
          ))}
        </Group>
      )}
    </Section>
  );
}

/** A finished season: its champion over their deck's art, and the way to your recap of it. */
function PastSeason({ entry }: { entry: HallOfFameSeason }) {
  const styles = useStyles();
  const champion = seasonChampion(entry.awards as ChampionAward[]);
  const record = champion && champion.wins != null && champion.losses != null ? `${champion.wins}–${champion.losses}` : null;
  return (
    <Section>
      <SectionHead title={entry.season.label} aside={monthLabel(entry.season.end)} />
      {champion && (
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={['Champion', champion.name, record ? `${champion.wins} wins, ${champion.losses} losses` : null].filter(Boolean).join(', ')}
          onPress={() => router.push({ pathname: '/players/[playerId]', params: { playerId: champion.playerId } })}
          style={({ pressed }) => pressed && styles.pressed}
        >
          <Art src={champion.art} position={{ top: '25%', left: '50%' }} scrim={CHAMPION_SCRIM} style={styles.champion}>
            <View style={styles.championOver}>
              <Icon name="crown" size={22} color={nightColors.accent} />
              <View>
                <Text variant="displayM" style={styles.onArt} numberOfLines={1}>
                  {champion.name}
                </Text>
                <View style={styles.championLine}>
                  {champion.colors.length > 0 && <ManaPips colors={champion.colors} />}
                  {record && (
                    <Text variant="bodyS" tabular style={styles.onArtQuiet}>
                      {record}
                    </Text>
                  )}
                </View>
              </View>
            </View>
          </Art>
        </Pressable>
      )}
      <Button variant="secondary" block icon="play" style={styles.recap} href={{ pathname: '/recap/[season]', params: { season: String(entry.season.number) } }}>
        Recap
      </Button>
    </Section>
  );
}

/** Seasons: the current one's line and top three, then every finished season's champion. */
export default function SeasonsScreen() {
  const styles = useStyles();
  const { player } = useAuth();
  const hasPod = !!player?.current_pod_id;
  const { currentSeason, isLoading: seasonsLoading } = useSeason();
  const hallOfFame = useQuery({ ...seasonsGetHallOfFameOptions(), enabled: hasPod });
  const standings = useQuery({
    ...seasonsGetSeasonStandingsOptions({ path: { season_number: currentSeason?.number ?? 0 }, query: { limit: 3 } }),
    enabled: hasPod && !!currentSeason,
  });
  const { refreshing, onRefresh } = usePullToRefresh(currentSeason ? [hallOfFame, standings] : [hallOfFame]);

  // Without a pod there are no seasons to show
  if (!hasPod) return <Redirect href="/" />;

  const history = hallOfFame.data ?? [];
  const live = currentSeason ? (standings.data ?? null) : null;
  const loading = hallOfFame.isPending || seasonsLoading || (!!currentSeason && standings.isPending);
  const failed = hallOfFame.isError || standings.isError;
  const retry = () => {
    void hallOfFame.refetch();
    if (currentSeason) void standings.refetch();
  };

  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh}>
      <Stack.Screen options={{ headerShown: false }} />
      <TopBar title="Seasons" />
      {loading ? (
        <ListLoading style={styles.state} />
      ) : !live && history.length === 0 && failed ? (
        <LoadFailed onRetry={retry} style={styles.state} />
      ) : !live && history.length === 0 ? (
        <EmptyState icon="crown" title="No seasons yet" style={styles.state}>
          <Button size="s" href={{ pathname: '/tracker', params: { mode: 'new' } }}>
            New game
          </Button>
        </EmptyState>
      ) : (
        <>
          {live && <CurrentSeason standings={live} myId={player?.id} />}
          {history.map((entry) => (
            <PastSeason key={entry.season.number} entry={entry} />
          ))}
        </>
      )}
    </Screen>
  );
}

const useStyles = makeStyles(({ colors, radius, space }) => ({
  state: { marginTop: space[10] },
  current: { marginTop: space[3] },
  line: { flexDirection: 'row', alignItems: 'center', gap: space[3], marginBottom: space[3] },
  track: { flex: 1, height: 3, borderRadius: 2, backgroundColor: colors.lineSubtle, overflow: 'hidden' },
  trackFill: { height: '100%', backgroundColor: colors.accent },
  champion: { height: 168, borderRadius: radius.md, overflow: 'hidden', backgroundColor: nightColors.bgRaised },
  championOver: { position: 'absolute', top: space[4], right: space[4], bottom: space[4], left: space[4], justifyContent: 'space-between' },
  championLine: { flexDirection: 'row', alignItems: 'center', gap: space[2], marginTop: space[1] },
  onArt: { color: nightColors.textPrimary },
  onArtQuiet: { color: nightColors.textSecondary },
  pressed: { opacity: 0.9 },
  recap: { marginTop: space[3] },
}));
