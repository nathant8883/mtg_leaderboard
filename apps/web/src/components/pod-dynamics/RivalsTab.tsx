import { statsHeadToHeads, statsMatrix, statsMatrixNames, statsMatrixTint, statsRivalHighlights, type StatsRival } from '@podpal/core';
import { Link } from 'react-router-dom';
import { useId, useState, type CSSProperties } from 'react';

import { usePod } from '../../contexts/PodContext';
import { useSeason } from '../../contexts/SeasonContext';
import { routes } from '../../routes';
import { podDynamicsApi } from '../../services/api';
import { useTheme } from '../../theme';
import { Avatar, Group, HeadToHead, IconFigures, LoadFailed, Loading, Row, Sheet, WinLossBar } from '../../ui';
import { NoGames } from './shared';
import { useLoad } from './useLoad';

interface RivalsTabProps {
  playerId?: string;
  playerName?: string | null;
  /** The player's photo. */
  playerSrc?: string | null;
}

/** Your best partner and nemesis, every player against every other as a win-rate matrix, then you against each of them. */
export function RivalsTab({ playerId, playerSrc }: RivalsTabProps) {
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
    'stats-rivals',
  );

  if (loading) return <Loading className="min-h-0 py-10" />;
  if (failed || !data) return <LoadFailed onRetry={retry} className="mt-5" />;

  const [matchups, together] = data;
  const matrix = statsMatrix(matchups);
  const rivals = statsHeadToHeads(
    together.partners,
    matrix.players.map((player) => player.id),
  );
  const highlights = statsRivalHighlights(together);
  if (matrix.players.length === 0 && rivals.length === 0) return <NoGames className="mt-5" />;

  // Photos come with the list of the people you have sat with; your own from your session
  const photos = new Map<string, string | null>(rivals.map((rival) => [rival.id, rival.avatar]));
  if (playerId) photos.set(playerId, playerSrc ?? null);

  const names = statsMatrixNames(matrix.players);

  const open = pair ? { row: matrix.players.find((p) => p.id === pair.row), column: matrix.players.find((p) => p.id === pair.column) } : null;
  const openCell = pair ? matrix.cells[pair.row]?.[pair.column] : undefined;

  return (
    <>
      {highlights.bestPartner || highlights.nemesis ? (
        <div className="stats-rival-cards mt-5">
          {highlights.bestPartner ? (
            <RivalCard title="Best partner" rival={highlights.bestPartner} value={`${highlights.bestPartner.percent}%`} word="Your win rate" />
          ) : null}
          {highlights.nemesis ? (
            <RivalCard
              title="Nemesis"
              rival={highlights.nemesis}
              value={highlights.nemesis.theirs}
              word={highlights.nemesis.theirs === 1 ? 'Win over you' : 'Wins over you'}
            />
          ) : null}
        </div>
      ) : null}

      {matrix.players.length > 1 ? (
        <>
          <h2 className={`stats-title ${highlights.bestPartner || highlights.nemesis ? 'mt-[26px]' : 'mt-5'}`}>Win rate against</h2>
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
          <Group>
            {rivals.map((rival) => (
              <Row
                key={rival.id}
                to={routes.player(rival.id)}
                leading={<Avatar name={rival.name} src={rival.avatar} />}
                trailing={
                  <span className="stats-h2h__record">
                    <b>
                      {rival.mine}–{rival.theirs}
                    </b>
                    <small>{rival.games === 1 ? '1 game' : `${rival.games} games`}</small>
                  </span>
                }
              >
                <span className="stats-h2h__name">{rival.name}</span>
                <WinLossBar wins={rival.mine} losses={rival.theirs} className="mt-2" />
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

/** Best partner or nemesis: who, and the one figure that makes them so. Opens their page. */
function RivalCard({ title, rival, value, word }: { title: string; rival: StatsRival; value: string | number; word: string }) {
  return (
    <Link to={routes.player(rival.id)} className="stats-rival-card">
      <span className="stats-rival-card__title">{title}</span>
      <span className="stats-rival-card__who">
        <Avatar name={rival.name} src={rival.avatar} size="s" />
        <span>{rival.name}</span>
      </span>
      <b>{value}</b>
      <small>{word}</small>
    </Link>
  );
}
