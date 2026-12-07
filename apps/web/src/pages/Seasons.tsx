import { monthLabel, seasonChampion, seasonProgress, seasonTag } from '@podpal/core';
import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';

import { LoadFailed } from '../components/me/LoadFailed';
import { useAuth } from '../contexts/AuthContext';
import { usePod } from '../contexts/PodContext';
import { useSeason } from '../contexts/SeasonContext';
import { routes } from '../routes';
import { seasonApi, type HallOfFameSeason, type SeasonStandings } from '../services/api';
import { Avatar, Button, Elo, EmptyState, Group, Icon, ManaPips, Row, Section, SectionHead, TopBar, avatarSrc } from '../ui';

/** The current season: how far along it is, and who leads it. */
function CurrentSeason({ standings, myId }: { standings: SeasonStandings; myId: string | undefined }) {
  const { season, players } = standings;
  const days = season.days_remaining;
  return (
    <Section className="mt-3">
      <div className="mb-3 flex items-baseline gap-3">
        <h2 className="type-display-s" aria-label={season.label}>
          {seasonTag(season.number)}
        </h2>
        <span
          className="me-season-track"
          role="progressbar"
          aria-label={season.label}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(seasonProgress(season) * 100)}
        >
          <i style={{ width: `${seasonProgress(season) * 100}%` }} />
        </span>
        <span className="type-caption text-text-tertiary tabular-nums" aria-label={`${days} ${days === 1 ? 'day' : 'days'} left`}>
          {days}d
        </span>
      </div>
      {players.length > 0 && (
        <Group>
          {players.map((player, index) => (
            <Row
              key={player.player_id}
              rank={index + 1}
              leading={<Avatar name={player.player_name} src={avatarSrc(player.custom_avatar, player.picture)} me={player.player_id === myId} decorative />}
              title={player.player_name}
              trailing={<Elo value={player.elo ?? '—'} size="m" />}
              to={routes.player(player.player_id)}
            />
          ))}
        </Group>
      )}
    </Section>
  );
}

/** A finished season: its champion over their deck's art, and the way to your recap of it. */
function PastSeason({ entry, recap }: { entry: HallOfFameSeason; recap: boolean }) {
  const champion = seasonChampion(entry.awards);
  return (
    <Section>
      <SectionHead title={entry.season.label} aside={monthLabel(entry.season.end)} />
      {champion && (
        <Link className="me-champ" to={routes.player(champion.playerId)} data-theme="night">
          {champion.art && <img className="me-champ__art" src={champion.art} alt="" loading="lazy" decoding="async" draggable={false} />}
          <span className="me-champ__over">
            <Icon name="crown" size={22} className="text-accent" title="Champion" />
            <span>
              <span className="block type-display-m">{champion.name}</span>
              <span className="mt-1 flex items-center gap-2 type-body-s text-text-secondary">
                {champion.colors.length > 0 && <ManaPips colors={champion.colors} />}
                {champion.wins != null && champion.losses != null && (
                  <span className="tabular-nums" aria-label={`${champion.wins} wins, ${champion.losses} losses`}>
                    {champion.wins}–{champion.losses}
                  </span>
                )}
              </span>
            </span>
          </span>
        </Link>
      )}
      {recap && (
        <Button variant="secondary" block icon="play" className="mt-3" to={routes.seasonRecap(entry.season.number)}>
          Recap
        </Button>
      )}
    </Section>
  );
}

/** Seasons: the current one's line and top three, then every finished season's champion. */
export function Seasons() {
  const { currentPlayer, isGuest } = useAuth();
  const { currentPod, loading: podLoading } = usePod();
  const { currentSeason } = useSeason();
  const [history, setHistory] = useState<HallOfFameSeason[]>([]);
  const [live, setLive] = useState<SeasonStandings | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const podId = currentPod?.id;
  const seasonNumber = currentSeason?.number;

  useEffect(() => {
    let stale = false;
    setLoading(true);
    Promise.allSettled([seasonApi.getHallOfFame(), seasonNumber != null ? seasonApi.getStandings(seasonNumber) : Promise.resolve(null)]).then(
      ([hall, standings]) => {
        if (stale) return;
        if (hall.status === 'fulfilled') setHistory(hall.value);
        else console.error('Error loading seasons:', hall.reason);
        if (standings.status === 'fulfilled') setLive(standings.value);
        else console.error('Error loading standings:', standings.reason);
        setFailed(hall.status === 'rejected' || standings.status === 'rejected');
        setLoading(false);
      },
    );
    return () => {
      stale = true;
    };
  }, [podId, seasonNumber, attempt]);

  const signedIn = !isGuest && !!currentPlayer;

  // Signed in without a pod: there are no seasons to show
  if (signedIn && !currentPod && !podLoading) return <Navigate to={routes.home()} replace />;

  return (
    <>
      <TopBar title="Seasons" />
      {loading ? (
        <div className="grid place-items-center py-16">
          <span className="pp-spinner" role="status" aria-label="Loading" />
        </div>
      ) : !live && history.length === 0 && failed ? (
        <LoadFailed onRetry={() => setAttempt((count) => count + 1)} className="mt-10" />
      ) : !live && history.length === 0 ? (
        <EmptyState icon="crown" title="No seasons yet" className="mt-10">
          <Button size="s" to={routes.matchTracker()}>
            New game
          </Button>
        </EmptyState>
      ) : (
        <>
          {live && <CurrentSeason standings={live} myId={signedIn ? currentPlayer.id : undefined} />}
          {history.map((entry) => (
            <PastSeason key={entry.season.number} entry={entry} recap={signedIn} />
          ))}
        </>
      )}
    </>
  );
}
