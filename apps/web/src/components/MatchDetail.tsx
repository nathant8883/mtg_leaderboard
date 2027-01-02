import { formatGameLength, gameDateFigure, gamePlacings, gameStory, gameTurns, gameWinner, type RecordedGame } from '@podpal/core';
import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';

import { useAuth } from '../contexts/AuthContext';
import { usePod } from '../contexts/PodContext';
import { routes } from '../routes';
import { matchApi } from '../services/api';
import { ArtHero, ArtThumb, Button, Elo, EmptyState, type Figure, Figures, GameStory, Group, Icon, IconButton, Loading, Row, Section, TopBar } from '../ui';
import { useBack } from './events/useBack';

interface ApiError {
  response?: { status?: number; data?: { detail?: unknown } };
}

/** The server answered that there is no such game (or that the address is not a game's). */
const isMissing = (err: unknown): boolean => [404, 422].includes((err as ApiError | null)?.response?.status ?? 0);

/** A game: who won with what, when and how long, the placings with Elo, and how it went. */
function MatchDetail() {
  const { matchId } = useParams<{ matchId: string }>();
  const { currentPlayer, isGuest } = useAuth();
  const [match, setMatch] = useState<RecordedGame | null>(null);
  const [loading, setLoading] = useState(true);
  // Why there is no game to show: it does not exist, or it could not be fetched (offline)
  const [problem, setProblem] = useState<'missing' | 'failed' | null>(null);
  const [attempt, setAttempt] = useState(0);
  const today = useMemo(() => new Date(), []);
  const back = useBack(routes.matches());

  // Editing a game (and deleting it, from its edit page) is a superuser's or its pod's admin's
  const { userPods } = usePod();
  const podAdmin = Boolean(match?.pod_id && userPods.some((pod) => pod.id === match.pod_id && pod.is_admin));
  const canManage = !isGuest && (Boolean(currentPlayer?.is_superuser) || podAdmin);

  useEffect(() => {
    if (!matchId) return;
    let stale = false;
    setLoading(true);
    setProblem(null);
    matchApi
      .getById(matchId)
      .then((data) => {
        if (!stale) setMatch(data as RecordedGame);
      })
      .catch((err) => {
        console.error('Error loading the game:', err);
        if (stale) return;
        setMatch(null);
        setProblem(isMissing(err) ? 'missing' : 'failed');
      })
      .finally(() => {
        if (!stale) setLoading(false);
      });
    return () => {
      stale = true;
    };
  }, [matchId, attempt]);

  if (loading) {
    return (
      <>
        <TopBar onBack={back} />
        <Loading />
      </>
    );
  }

  if (!match) {
    return (
      <>
        <TopBar onBack={back} />
        {problem === 'failed' ? (
          <EmptyState className="mt-4" icon="dice" title="Game didn't load">
            <Button size="s" onClick={() => setAttempt((count) => count + 1)}>
              Try again
            </Button>
          </EmptyState>
        ) : (
          <EmptyState className="mt-4" icon="dice" title="Game not found">
            <Button size="s" to={routes.matches()}>
              Games
            </Button>
          </EmptyState>
        )}
      </>
    );
  }

  const winner = gameWinner(match);
  const placings = gamePlacings(match);
  const story = gameStory(match);
  const turns = gameTurns(match);
  const date = gameDateFigure(match.match_date, today);
  const length = formatGameLength(match.duration_seconds);

  const figures: Figure[] = [
    ...(date ? [{ key: 'date', value: date.value, label: date.label }] : []),
    ...(length ? [{ key: 'length', value: length, label: 'Length' }] : []),
    { key: 'players', value: match.players.length, label: 'Players' },
  ];

  return (
    <>
      <ArtHero
        art={winner?.commander_image_url}
        onBack={back}
        actions={canManage && match.id ? <IconButton icon="edit" label="Edit game" variant="scrim" to={routes.adminGame(match.id, 'match')} /> : undefined}
        kicker={winner ? <Icon name="crown" size={22} title="Winner" /> : undefined}
        title={winner?.player_name ?? 'Game'}
        sub={winner?.deck_name}
      />

      <Figures className="mt-[18px]" items={figures} columns={3} />

      <Section className="mt-6">
        <Group>
          {placings.map(({ seat, place }) => (
            <Row
              key={`${seat.player_id}-${seat.deck_id}`}
              to={routes.player(seat.player_id)}
              rank={place ?? undefined}
              rankVariant="place"
              leading={
                <>
                  {place == null ? <span className="games-noplace" aria-hidden="true" /> : null}
                  <ArtThumb src={seat.commander_image_url} />
                </>
              }
              title={seat.player_name}
              sub={seat.deck_name}
              trailing={seat.elo_after != null ? <Elo value={seat.elo_after} delta={seat.elo_change} size="m" /> : undefined}
            />
          ))}
        </Group>
      </Section>

      {turns.length > 0 && (
        <Section title="Turns">
          <div className="games-turns">
            {turns.map(({ seat, time, turns: count, share }) => (
              <div key={seat.player_id} className="games-turns__row">
                <span className="type-body text-text-primary">{seat.player_name}</span>
                <span className="games-turns__bar" aria-hidden="true">
                  <i style={{ width: `${share * 100}%` }} />
                </span>
                <span className="games-turns__time">
                  <b className="type-stat-m">{time}</b>
                  <small className="type-caption text-text-secondary">{count}</small>
                </span>
              </div>
            ))}
          </div>
        </Section>
      )}

      {story.length > 0 && (
        <Section title="How it went">
          <GameStory steps={story} />
        </Section>
      )}
    </>
  );
}

export default MatchDetail;
