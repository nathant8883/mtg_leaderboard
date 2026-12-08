import { statsHeadToHeads, statsMatrix, statsMatrixNames, statsMatrixTint } from '@podpal/core';
import { useId, useState, type CSSProperties } from 'react';

import { usePod } from '../../contexts/PodContext';
import { useSeason } from '../../contexts/SeasonContext';
import { routes } from '../../routes';
import { podDynamicsApi } from '../../services/api';
import { useTheme } from '../../theme';
import { HeadToHead, IconFigures, LoadFailed, Loading, Sheet } from '../../ui';
import { NoGames } from './shared';
import { useLoad } from './useLoad';

interface RivalsTabProps {
  playerId?: string;
  playerName?: string | null;
  /** The player's photo. */
  playerSrc?: string | null;
}

/** Every player against every other as a win-rate matrix, then you against each of them. */
export function RivalsTab({ playerId, playerName, playerSrc }: RivalsTabProps) {
  const { selected: season } = useSeason();
  const { currentPod } = usePod();
  const { resolved: theme } = useTheme();
  const hatch = useId();
  // The pairing a tapped cell opens; it stays while its sheet slides away
  const [pair, setPair] = useState<{ row: string; column: string } | null>(null);
  const [pairOpen, setPairOpen] = useState(false);
  const { data, loading, failed, retry } = useLoad(
    () => Promise.all([podDynamicsApi.getMatchups(season), podDynamicsApi.getGamesTogether(playerId, season)]),
    [playerId, season, currentPod?.id],
  );

  if (loading) return <Loading className="min-h-0 py-10" />;
  if (failed || !data) return <LoadFailed onRetry={retry} className="mt-5" />;

  const [matchups, together] = data;
  const matrix = statsMatrix(matchups);
  const rivals = statsHeadToHeads(
    together.partners,
    matrix.players.map((player) => player.id),
  );
  if (matrix.players.length === 0 && rivals.length === 0) return <NoGames className="mt-5" />;

  // Photos come with the list of the people you have sat with; your own from your session
  const photos = new Map<string, string | null>(rivals.map((rival) => [rival.id, rival.avatar]));
  if (playerId) photos.set(playerId, playerSrc ?? null);

  const names = statsMatrixNames(matrix.players);

  const open = pair ? { row: matrix.players.find((p) => p.id === pair.row), column: matrix.players.find((p) => p.id === pair.column) } : null;
  const openCell = pair ? matrix.cells[pair.row]?.[pair.column] : undefined;

  return (
    <>
      {matrix.players.length > 1 ? (
        <>
          <h2 className="stats-title mt-5">Win rate against</h2>
          <svg width="0" height="0" className="absolute" aria-hidden="true">
            <defs>
              <pattern id={hatch} width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
                <rect className="stats-mx__hatch" width="4" height="8" />
              </pattern>
            </defs>
          </svg>
          <div className="stats-mx-scroll">
            <div className="stats-mx" style={{ '--stats-cols': matrix.players.length } as CSSProperties}>
              <span />
              {matrix.players.map((column) => (
                <span key={column.id} className={`stats-mx__name stats-mx__name--top${column.id === playerId ? ' stats-mx__name--me' : ''}`} title={column.name}>
                  {names.get(column.id)}
                </span>
              ))}
              {matrix.players.flatMap((row) => [
                <span key={`row-${row.id}`} className={`stats-mx__name${row.id === playerId ? ' stats-mx__name--me' : ''}`} title={row.name}>
                  {names.get(row.id)}
                </span>,
                ...matrix.players.map((column) => {
                  const key = `${row.id}-${column.id}`;
                  if (column.id === row.id) {
                    return (
                      <span key={key} className="stats-mx__self" aria-hidden="true">
                        <svg>
                          <rect width="100%" height="100%" fill={`url(#${hatch})`} />
                        </svg>
                      </span>
                    );
                  }
                  const cell = matrix.cells[row.id][column.id];
                  const tint = statsMatrixTint(cell.percent, theme);
                  return (
                    <button
                      key={key}
                      type="button"
                      className={`stats-mx__cell${tint.inverse ? ' stats-mx__cell--inverse' : ''}${cell.percent == null ? ' stats-mx__cell--none' : ''}`}
                      style={{ '--stats-tint': `${Math.round(tint.strength * 100)}%` } as CSSProperties}
                      aria-label={
                        cell.percent == null
                          ? `${row.name} against ${column.name}: ${cell.games} ${cell.games === 1 ? 'game' : 'games'} together`
                          : `${row.name} against ${column.name}: ${cell.percent}%`
                      }
                      onClick={() => {
                        setPair({ row: row.id, column: column.id });
                        setPairOpen(true);
                      }}
                    >
                      {cell.percent ?? '–'}
                    </button>
                  );
                }),
              ])}
            </div>
          </div>
        </>
      ) : null}

      {rivals.length > 0 ? (
        <>
          <h2 className={`stats-title ${matrix.players.length > 1 ? 'mt-[26px]' : 'mt-5'}`}>Head to head</h2>
          <div className="grid gap-2">
            {rivals.map((rival) => (
              <HeadToHead
                key={rival.id}
                left={{ name: playerName ?? 'You', src: playerSrc, me: true, wins: rival.mine }}
                right={{ name: rival.name, src: rival.avatar, wins: rival.theirs }}
                to={routes.player(rival.id)}
              />
            ))}
          </div>
        </>
      ) : null}

      <Sheet
        open={pairOpen}
        onClose={() => setPairOpen(false)}
        title={open?.row && open.column ? `${open.row.name} and ${open.column.name}` : undefined}
        label="Head to head"
      >
        {open?.row && open.column && openCell ? (
          <div className="grid gap-4">
            <HeadToHead
              left={{ name: open.row.name, src: photos.get(open.row.id), me: open.row.id === playerId, wins: openCell.wins }}
              right={{ name: open.column.name, src: photos.get(open.column.id), me: open.column.id === playerId, wins: openCell.losses }}
            />
            <IconFigures size="s" items={[{ value: openCell.games, word: openCell.games === 1 ? 'game together' : 'games together' }]} />
          </div>
        ) : null}
      </Sheet>
    </>
  );
}
