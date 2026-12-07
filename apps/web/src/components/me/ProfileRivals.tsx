import { rivals, type Rival } from '@podpal/core';
import { useEffect, useState } from 'react';

import { useSeason } from '../../contexts/SeasonContext';
import { routes } from '../../routes';
import { playerApi, podDynamicsApi, type Player } from '../../services/api';
import { Button, EmptyState, HeadToHead, avatarSrc } from '../../ui';
import { LoadFailed } from './LoadFailed';

interface ProfileRivalsProps {
  playerId: string;
  playerName: string;
  playerPhoto: string | null;
}

/** A player against everyone they have shared a table with: one head-to-head bar each. */
export function ProfileRivals({ playerId, playerName, playerPhoto }: ProfileRivalsProps) {
  const { selected: season } = useSeason();
  const [list, setList] = useState<Rival[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [faces, setFaces] = useState<Record<string, string | null>>({});

  useEffect(() => {
    let stale = false;
    const load = () =>
      podDynamicsApi
        .getMatchups(season)
        .then((data) => {
          if (stale) return;
          setList(rivals(data, playerId));
          setFailed(false);
        })
        .catch((err) => {
          console.error('Error loading matchups:', err);
          if (stale) return;
          setList((before) => before ?? []);
          setFailed(true);
        });
    load();
    window.addEventListener('podSwitched', load);
    return () => {
      stale = true;
      window.removeEventListener('podSwitched', load);
    };
  }, [playerId, season, attempt]);

  // The matchups carry names only: photos come from the pod's players
  useEffect(() => {
    let stale = false;
    playerApi
      .getAll()
      .then((players: Player[]) => {
        if (stale) return;
        const photos: Record<string, string | null> = {};
        for (const player of players) {
          if (player.id) photos[player.id] = avatarSrc(player.custom_avatar, player.picture);
        }
        setFaces(photos);
      })
      .catch(() => {
        // Initials stand in
      });
    return () => {
      stale = true;
    };
  }, []);

  if (list == null) {
    return (
      <div className="grid place-items-center py-10">
        <span className="pp-spinner" role="status" aria-label="Loading" />
      </div>
    );
  }

  if (list.length === 0 && failed) return <LoadFailed onRetry={() => setAttempt((count) => count + 1)} />;

  if (list.length === 0) {
    return (
      <EmptyState icon="swords" title="No rivals yet">
        <Button size="s" to={routes.matchTracker()}>
          New game
        </Button>
      </EmptyState>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      {list.map((rival) => (
        <HeadToHead
          key={rival.id}
          left={{ name: playerName, src: playerPhoto, me: true, wins: rival.mine }}
          right={{ name: rival.name, src: faces[rival.id], wins: rival.theirs }}
          aria-label={`${playerName} ${rival.mine} wins, ${rival.name} ${rival.theirs} wins`}
          to={routes.player(rival.id)}
        />
      ))}
    </div>
  );
}
