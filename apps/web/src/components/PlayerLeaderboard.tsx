import { playerStandings } from '@podpal/core';
import { Link } from 'react-router-dom';

import { useAuth } from '../contexts/AuthContext';
import { usePod } from '../contexts/PodContext';
import { useSeason } from '../contexts/SeasonContext';
import { routes } from '../routes';
import type { PlayerLeaderboardEntry } from '../services/api';
import { Avatar, Button, Elo, EmptyState, Group, Row, Sparkline, WinLossBar, avatarSrc } from '../ui';
import { useEloSeries } from './me/caches';
import { LoadFailed } from './me/LoadFailed';

interface PlayerLeaderboardProps {
  players: PlayerLeaderboardEntry[];
  loading?: boolean;
  /** The request failed: with nothing from before, the list offers to ask again. */
  failed?: boolean;
  onRetry?: () => void;
}

/** The pod's standings: ranked players as rows, and those yet to rank as a strip of faces under them. */
function PlayerLeaderboard({ players, loading = false, failed = false, onRetry }: PlayerLeaderboardProps) {
  const { currentPlayer } = useAuth();
  const { currentPod } = usePod();
  const { selected: season } = useSeason();
  const { ranked, provisional } = playerStandings(players);
  // The lines are kept by pod: none is asked for until the pod is known
  const podId = currentPod?.id;
  const series = useEloSeries(podId ? ranked.map(({ entry }) => entry.player_id) : [], season, podId);

  if (loading && players.length === 0) {
    return (
      <div className="grid place-items-center py-16">
        <span className="pp-spinner" role="status" aria-label="Loading" />
      </div>
    );
  }

  if (players.length === 0 && failed && onRetry) return <LoadFailed onRetry={onRetry} className="mt-10" />;

  if (players.length === 0) {
    return (
      <EmptyState icon="d20" title="No games yet" className="mt-10">
        <Button size="s" to={routes.matchTracker()}>
          New game
        </Button>
      </EmptyState>
    );
  }

  return (
    <>
      {ranked.length > 0 && (
        <Group>
          {ranked.map(({ rank, entry }) => (
            <Row
              key={entry.player_id}
              // On a row too narrow for both, the name keeps its room and the sparkline goes
              className="@container min-h-[68px]"
              rank={rank}
              leading={
                <Avatar name={entry.player_name} src={avatarSrc(entry.custom_avatar, entry.picture)} me={entry.player_id === currentPlayer?.id} decorative />
              }
              trailing={
                <>
                  <Sparkline values={series[entry.player_id] ?? []} className="@max-[300px]:hidden" />
                  <Elo className="w-14" value={entry.elo ?? '—'} delta={entry.elo_change} />
                </>
              }
              to={routes.player(entry.player_id)}
            >
              <span className="block truncate type-title">{entry.player_name}</span>
              <WinLossBar wins={entry.wins} losses={entry.losses} className="mt-2 w-[120px] @max-[300px]:max-w-full" />
            </Row>
          ))}
        </Group>
      )}

      {provisional.length > 0 && (
        <div className="me-prov">
          {provisional.map((group) => (
            <div key={group.played} className="me-prov__group">
              <span className="me-prov__faces">
                {group.entries.map((entry) => (
                  <Link key={entry.player_id} to={routes.player(entry.player_id)} aria-label={entry.player_name}>
                    <Avatar name={entry.player_name} src={avatarSrc(entry.custom_avatar, entry.picture)} size="s" decorative />
                  </Link>
                ))}
              </span>
              <span className="me-prov__dots" role="img" aria-label={`${group.played} of ${group.needed} games`}>
                {Array.from({ length: group.needed }, (_, index) => (
                  <i key={index} className={index < group.played ? 'me-prov__dot me-prov__dot--on' : 'me-prov__dot'} />
                ))}
              </span>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

export default PlayerLeaderboard;
