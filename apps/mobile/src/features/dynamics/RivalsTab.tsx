import { statsHeadToHeads, statsMatrix } from '@podpal/core';
import { podDynamicsGetGamesTogetherStatsOptions, podDynamicsGetHeadToHeadMatchupsOptions } from '@podpal/api-client/query';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { View } from 'react-native';

import { makeStyles } from '@/theme';
import { HeadToHead, IconFigures, LoadFailed, LoadingBlock, Sheet } from '@/ui';

import { MatchupMatrix } from './MatchupMatrix';
import { loadState, NoGames, photo, STATE_GAP, StatsTitle } from './parts';

interface RivalsTabProps {
  playerId: string;
  playerName: string;
  /** The player's photos, in the order to try them. */
  playerSrc: readonly string[];
  season: string;
}

/** Every player against every other as a win-rate matrix, then you against each of them. */
export function RivalsTab({ playerId, playerName, playerSrc, season }: RivalsTabProps) {
  const styles = useStyles();
  // The pairing a tapped cell opens; it stays while its sheet slides away
  const [pair, setPair] = useState<{ row: string; column: string } | null>(null);
  const [pairOpen, setPairOpen] = useState(false);
  const matchups = useQuery(podDynamicsGetHeadToHeadMatchupsOptions({ query: { season } }));
  const together = useQuery(podDynamicsGetGamesTogetherStatsOptions({ query: { player_id: playerId, season } }));

  const state = loadState([matchups, together]);
  if (state === 'loading') return <LoadingBlock />;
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
  if (matrix.players.length === 0 && rivals.length === 0) return <NoGames />;

  // Photos come with the list of the people you have sat with; your own from your session
  const photos = new Map<string, string | readonly string[] | null>(rivals.map((rival) => [rival.id, photo(rival.avatar)]));
  photos.set(playerId, playerSrc);

  const open = pair ? { row: matrix.players.find((p) => p.id === pair.row), column: matrix.players.find((p) => p.id === pair.column) } : null;
  const openCell = pair ? matrix.cells[pair.row]?.[pair.column] : undefined;
  const hasMatrix = matrix.players.length > 1;

  return (
    <>
      {hasMatrix ? (
        <>
          <StatsTitle aside="row vs column" style={styles.first}>
            Win rate against
          </StatsTitle>
          <MatchupMatrix
            matrix={matrix}
            playerId={playerId}
            photos={photos}
            onOpen={(row, column) => {
              setPair({ row, column });
              setPairOpen(true);
            }}
          />
        </>
      ) : null}

      {rivals.length > 0 ? (
        <>
          <StatsTitle style={hasMatrix ? styles.next : styles.first}>Head to head</StatsTitle>
          <View style={styles.rivals}>
            {rivals.map((rival) => (
              <HeadToHead
                key={rival.id}
                left={{ name: playerName, src: playerSrc, me: true, wins: rival.mine }}
                right={{ name: rival.name, src: photo(rival.avatar), wins: rival.theirs }}
                href={{ pathname: '/players/[playerId]', params: { playerId: rival.id } }}
              />
            ))}
          </View>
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

const useStyles = makeStyles(({ space }) => ({
  first: { marginTop: space[5] },
  next: { marginTop: 26 },
  rivals: { gap: space[2] },
  pair: { gap: space[4] },
}));
