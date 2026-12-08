import { statsHeadToHeads, statsMatrix, statsRivalHighlights, type StatsRival } from '@podpal/core';
import { podDynamicsGetGamesTogetherStatsOptions, podDynamicsGetHeadToHeadMatchupsOptions } from '@podpal/api-client/query';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { View } from 'react-native';

import { makeStyles, useTheme } from '@/theme';
import { Avatar, elevationStyle, Group, HeadToHead, IconFigures, LoadFailed, Loading, Press, Row, Sheet, Text, WinLossBar } from '@/ui';

import { MatchupMatrix } from './MatchupMatrix';
import { loadState, NoGames, photo, STATE_GAP, StatsTitle } from './parts';

interface RivalsTabProps {
  playerId: string;
  playerName: string;
  /** The player's photos, in the order to try them. */
  playerSrc: readonly string[];
  season: string;
}

/** Your best partner and nemesis, every player against every other as a win-rate matrix, then you against each of them. */
export function RivalsTab({ playerId, playerSrc, season }: RivalsTabProps) {
  const styles = useStyles();
  // The pairing a tapped cell opens; it stays while its sheet slides away
  const [pair, setPair] = useState<{ row: string; column: string } | null>(null);
  const [pairOpen, setPairOpen] = useState(false);
  const matchups = useQuery(podDynamicsGetHeadToHeadMatchupsOptions({ query: { season } }));
  const together = useQuery(podDynamicsGetGamesTogetherStatsOptions({ query: { player_id: playerId, season } }));

  const state = loadState([matchups, together]);
  if (state === 'loading') return <Loading />;
  if (state === 'failed' || !matchups.data || !together.data) {
    return (
      <LoadFailed style={STATE_GAP}
        onRetry={() => {
          void matchups.refetch();
          void together.refetch();
        }}
      />
    );
  }

  const matrix = statsMatrix(matchups.data);
  const rivals = statsHeadToHeads(
    together.data.partners,
    matrix.players.map((player) => player.id),
  );
  const highlights = statsRivalHighlights(together.data);
  const hasHighlights = Boolean(highlights.bestPartner || highlights.nemesis);
  if (matrix.players.length === 0 && rivals.length === 0) return <NoGames />;

  // Photos come with the list of the people you have sat with; your own from your session
  const photos = new Map<string, string | readonly string[] | null>(rivals.map((rival) => [rival.id, photo(rival.avatar)]));
  photos.set(playerId, playerSrc);

  const open = pair ? { row: matrix.players.find((p) => p.id === pair.row), column: matrix.players.find((p) => p.id === pair.column) } : null;
  const openCell = pair ? matrix.cells[pair.row]?.[pair.column] : undefined;
  const hasMatrix = matrix.players.length > 1;

  return (
    <>
      {hasHighlights ? (
        <View style={[styles.cards, styles.first]}>
          {highlights.bestPartner ? (
            <RivalCard title="Best partner" rival={highlights.bestPartner} value={`${highlights.bestPartner.percent}%`} word="Your win rate" />
          ) : null}
          {highlights.nemesis ? (
            <RivalCard
              title="Nemesis"
              rival={highlights.nemesis}
              value={String(highlights.nemesis.theirs)}
              word={highlights.nemesis.theirs === 1 ? 'Win over you' : 'Wins over you'}
            />
          ) : null}
        </View>
      ) : null}

      {hasMatrix ? (
        <>
          <StatsTitle style={hasHighlights ? styles.next : styles.first}>Win rate against</StatsTitle>
          <MatchupMatrix
            matrix={matrix}
            playerId={playerId}
            onOpen={(row, column) => {
              setPair({ row, column });
              setPairOpen(true);
            }}
          />
        </>
      ) : null}

      {rivals.length > 0 ? (
        <>
          <StatsTitle style={hasMatrix || hasHighlights ? styles.next : styles.first}>Head to head</StatsTitle>
          <Group>
            {rivals.map((rival) => (
              <Row
                key={rival.id}
                href={{ pathname: '/players/[playerId]', params: { playerId: rival.id } }}
                leading={<Avatar name={rival.name} src={photo(rival.avatar)} />}
                trailing={
                  <View style={styles.record}>
                    <Text variant="statM" tabular>
                      {rival.mine}–{rival.theirs}
                    </Text>
                    <Text variant="caption" color="textTertiary">
                      {rival.games === 1 ? '1 game' : `${rival.games} games`}
                    </Text>
                  </View>
                }
              >
                <View style={styles.rivalBody}>
                  <Text variant="title" numberOfLines={1}>
                    {rival.name}
                  </Text>
                  <WinLossBar wins={rival.mine} losses={rival.theirs} style={styles.bar} />
                </View>
              </Row>
            ))}
          </Group>
        </>
      ) : null}

      <Sheet
        open={pairOpen}
        onClose={() => setPairOpen(false)}
        title={open?.row && open.column ? `${open.row.name} and ${open.column.name}` : undefined}
        label="Head to head"
        contentStyle={styles.pair}
      >
        {open?.row && open.column && openCell ? (
          <>
            <HeadToHead
              left={{ name: open.row.name, src: photos.get(open.row.id), me: open.row.id === playerId, wins: openCell.wins }}
              right={{ name: open.column.name, src: photos.get(open.column.id), me: open.column.id === playerId, wins: openCell.losses }}
            />
            <IconFigures size="s" items={[{ value: openCell.games, word: openCell.games === 1 ? 'game together' : 'games together' }]} />
          </>
        ) : null}
      </Sheet>
    </>
  );
}

/** Best partner or nemesis: who, and the one figure that makes them so. Opens their page. */
function RivalCard({ title, rival, value, word }: { title: string; rival: StatsRival; value: string; word: string }) {
  const styles = useStyles();
  const { name: theme } = useTheme();
  return (
    <Press
      href={{ pathname: '/players/[playerId]', params: { playerId: rival.id } }}
      label={`${title}: ${rival.name}, ${value} ${word}`}
      style={[styles.card, elevationStyle(theme, 1)]}
    >
      <Text variant="label" color="textTertiary">
        {title}
      </Text>
      <View style={styles.who}>
        <Avatar name={rival.name} src={photo(rival.avatar)} size="s" />
        <Text variant="title" numberOfLines={1} style={styles.whoName}>
          {rival.name}
        </Text>
      </View>
      <Text variant="statL" tabular style={styles.cardValue}>
        {value}
      </Text>
      <Text variant="caption" color="textSecondary">
        {word}
      </Text>
    </Press>
  );
}

const useStyles = makeStyles(({ colors, radius, space }) => ({
  first: { marginTop: space[5] },
  next: { marginTop: 26 },
  pair: { gap: space[4] },
  cards: { flexDirection: 'row', gap: space[2] },
  card: { flex: 1, minWidth: 0, gap: 6, paddingVertical: 12, paddingHorizontal: 14, borderRadius: radius.md, backgroundColor: colors.bgSurface },
  who: { flexDirection: 'row', alignItems: 'center', gap: space[2], minWidth: 0 },
  whoName: { flexShrink: 1 },
  cardValue: { marginTop: space[1] },
  rivalBody: { flex: 1, minWidth: 0 },
  bar: { marginTop: space[2] },
  record: { alignItems: 'flex-end', gap: space[1] },
}));
