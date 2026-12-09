import { filterRankings, powerFilters, powerText, preconDivider, type PowerFilter } from '@podpal/core';
import { powerGetPowerRankingsOptions } from '@podpal/api-client/query';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Fragment, useState } from 'react';
import { View } from 'react-native';

import { STATE_GAP } from '@/features/dynamics/parts';
import { usePullToRefresh } from '@/features/stats/usePullToRefresh';
import { useAuth } from '@/lib/auth/AuthProvider';
import { makeStyles } from '@/theme';
import { ArtThumb, Chip, Elo, EmptyState, Group, LoadFailed, Loading, Row, Screen, Text, TopBar } from '@/ui';

import { PowerStrip } from './PowerStrip';

/** The pod's decks by power, highest first; `from` tints the deck it was opened from. */
export function PowerRankingsScreen({ from }: { from: string | null }) {
  const styles = useStyles();
  const { player } = useAuth();
  const viewerId = player?.id ?? null;

  const [filter, setFilter] = useState<PowerFilter>('all');
  const [season, setSeason] = useState(false);
  const rankings = useQuery(powerGetPowerRankingsOptions({ query: { season: season ? 'current' : 'all' } }));
  const { refreshing, onRefresh } = usePullToRefresh([rankings]);
  const data = rankings.data;

  const filters = data ? powerFilters(data.decks) : [];
  // A bracket chip that the season's decks no longer have falls back to every deck
  const active: PowerFilter = filters.some((f) => f.value === filter) ? filter : 'all';
  const rows = data ? filterRankings(data.decks, active, viewerId) : [];
  const divider = preconDivider(rows, data?.precons);
  const preconRow = data?.precons ? (
    <View style={styles.precon} accessible accessibilityLabel={`Precon ${powerText(data.precons.median)}`}>
      <View style={[styles.preconLine, styles.preconLead]} />
      <Text variant="label" color="textSecondary">
        Precon
      </Text>
      <Text style={styles.preconValue}>{powerText(data.precons.median)}</Text>
      <View style={styles.preconLine} />
    </View>
  ) : null;
  const back = () => (router.canGoBack() ? router.back() : router.replace('/stats'));

  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh}>
      <TopBar onBack={back} title="Power" />
      {!data ? (
        rankings.isError ? <LoadFailed style={STATE_GAP} onRetry={() => void rankings.refetch()} /> : <Loading />
      ) : (
        <>
          <View style={styles.chips}>
            {filters.map((f) => (
              <Chip key={f.value} on={active === f.value} onPress={() => setFilter(f.value)}>
                {f.label}
              </Chip>
            ))}
            {data.current_season ? (
              <Chip on={season} onPress={() => setSeason((on) => !on)}>
                {data.current_season.label}
              </Chip>
            ) : null}
          </View>

          {rows.length === 0 ? (
            <EmptyState icon="deck" title="No decks yet" style={STATE_GAP} />
          ) : (
            <>
              <PowerStrip
                dots={rows.map(({ deck }) => ({ deck_id: deck.deck_id, player_id: deck.player_id, power: deck.power }))}
                viewerId={viewerId}
                rank
                mark={data.precons?.median}
              />
              <Group style={styles.list}>
                {rows.map(({ deck, rank }, index) => (
                  <Fragment key={deck.deck_id}>
                    {index === divider ? preconRow : null}
                    <Row
                      style={deck.deck_id === from ? styles.from : undefined}
                      rank={rank}
                      leading={<ArtThumb src={deck.commander_image_url} width={56} />}
                      accessibilityLabel={`${deck.deck_name}, ${deck.player_name}${deck.bracket != null ? `, bracket ${deck.bracket}` : ''}, power ${powerText(deck.power)}`}
                      trailing={<Elo value={powerText(deck.power)} />}
                      href={{ pathname: '/deck/[deckId]', params: { deckId: deck.deck_id, tab: 'power' } }}
                    >
                      <Text variant="title" numberOfLines={1}>
                        {deck.deck_name}
                      </Text>
                      <View style={styles.sub}>
                        <Text variant="bodyS" color="textSecondary" numberOfLines={1} style={styles.owner}>
                          {deck.player_name}
                        </Text>
                        {deck.bracket != null ? (
                          <View style={styles.tag}>
                            <Text style={styles.tagText}>B{deck.bracket}</Text>
                          </View>
                        ) : null}
                      </View>
                    </Row>
                  </Fragment>
                ))}
                {divider === rows.length ? preconRow : null}
              </Group>
            </>
          )}
        </>
      )}
    </Screen>
  );
}

const useStyles = makeStyles(({ colors, radius, space, type }) => ({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2], marginTop: space[2] },
  list: { marginTop: space[5] },
  from: { backgroundColor: colors.accentSoft },
  sub: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  owner: { flexShrink: 1 },
  tag: { height: 20, paddingHorizontal: 6, justifyContent: 'center', borderRadius: radius.xs, backgroundColor: colors.bgRaised },
  tagText: { fontFamily: type.title.fontFamily, fontSize: 12, lineHeight: 14, color: colors.textSecondary },
  // Where a recent precon sits among the decks
  precon: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: space[4] },
  preconLine: { flex: 1, height: 1, backgroundColor: colors.lineStrong },
  preconLead: { flex: 0, width: 12 },
  preconValue: { fontFamily: type.statM.fontFamily, fontSize: 18, lineHeight: 20, fontVariant: ['tabular-nums'], color: colors.textSecondary },
}));
