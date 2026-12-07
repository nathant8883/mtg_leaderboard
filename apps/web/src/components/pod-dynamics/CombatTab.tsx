import { statsKnockoutTargets, statsKnockouts, type Match, type StatsKnockoutTarget } from '@podpal/core';
import { useEffect, useState } from 'react';

import { usePod } from '../../contexts/PodContext';
import { useSeason } from '../../contexts/SeasonContext';
import { matchApi, podDynamicsApi } from '../../services/api';
import { Avatar, Group, Row } from '../../ui';
import { LoadFailed, Loading, NoGames } from './shared';
import { useLoad } from './useLoad';

interface CombatTabProps {
  playerId?: string;
}

const PAGE = 200;

/** The pod's games, newest first, as far back as `start` (a `YYYY-MM-DD` day) or all of them. */
async function gamesSince(start?: string | null): Promise<Match[]> {
  const games: Match[] = [];
  for (let skip = 0; ; skip += PAGE) {
    const page = await matchApi.getAll(PAGE, skip);
    games.push(...page);
    if (page.length < PAGE) break;
    // Newest first: once a page reaches back past the first day there is nothing more to want
    if (start && page[page.length - 1].match_date < start) break;
  }
  return games;
}

/** The knockout list: each player's count against the leader's, and who they knock out most. */
export function CombatTab({ playerId }: CombatTabProps) {
  const { selected: season, selectedSeason } = useSeason();
  const { currentPod } = usePod();
  const podId = currentPod?.id;
  const { data, loading, failed, retry } = useLoad(() => podDynamicsApi.getEliminationStats(season), [season, podId]);

  // "Mostly" is counted from the games themselves and fills in when they arrive
  const start = season === 'all' ? null : (selectedSeason?.start ?? null);
  const end = season === 'all' ? null : (selectedSeason?.end ?? null);
  const [targets, setTargets] = useState<Record<string, StatsKnockoutTarget>>({});
  useEffect(() => {
    let stale = false;
    setTargets({});
    gamesSince(start)
      .then((games) => {
        if (!stale) setTargets(statsKnockoutTargets(games, { start, end }));
      })
      .catch((error) => {
        console.error('Error loading games:', error);
      });
    return () => {
      stale = true;
    };
  }, [start, end, podId]);

  if (loading) return <Loading />;
  if (failed || !data) return <LoadFailed onRetry={retry} className="mt-[18px]" />;

  const rows = statsKnockouts(data.kill_leaders);
  if (rows.length === 0) return <NoGames icon="swords" title="No knockouts yet" className="mt-[18px]" />;

  return (
    <Group className="mt-[18px]">
      {rows.map((row) => (
        <Row key={row.id} className="min-h-[70px]" leading={<Avatar name={row.name} src={row.avatar} me={row.id === playerId} decorative />}>
          <span className="stats-ko__line">
            <span className="stats-ko__name">{row.name}</span>
            <span className="stats-ko__count">
              <b>{row.knockouts}</b> {row.knockouts === 1 ? 'knockout' : 'knockouts'}
            </span>
          </span>
          <span className="stats-meter stats-meter--loss" aria-hidden="true">
            <i style={{ width: `${Math.round(row.share * 100)}%` }} />
          </span>
          <span className="stats-ko__sub">{targets[row.id] ? `Mostly ${targets[row.id].name}` : null}</span>
        </Row>
      ))}
    </Group>
  );
}
