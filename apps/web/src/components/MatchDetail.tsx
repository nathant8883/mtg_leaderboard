import {
  buildStory,
  formatGameLength,
  gameDateFigure,
  gamePlacings,
  gameWinner,
  type CreateMatchRequest,
  type RecordedGame,
} from '@podpal/core';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { useAuth } from '../contexts/AuthContext';
import { routes } from '../routes';
import { deckApi, matchApi, playerApi, type Deck, type Player } from '../services/api';
import {
  ArtHero,
  ArtThumb,
  Button,
  Elo,
  EmptyState,
  Figures,
  GameStory,
  Group,
  Icon,
  IconButton,
  Row,
  Section,
  Sheet,
  TopBar,
  showToast,
  type Figure,
} from '../ui';
import { useBack } from './events/useBack';
import MatchForm from './MatchForm';

interface ApiError {
  response?: { status?: number; data?: { detail?: unknown } };
}

const errorDetail = (err: unknown): string | null => {
  const detail = (err as ApiError | null)?.response?.data?.detail;
  return typeof detail === 'string' ? detail : null;
};

/** The server answered that there is no such game (or that the address is not a game's). */
const isMissing = (err: unknown): boolean => [404, 422].includes((err as ApiError | null)?.response?.status ?? 0);

/** A game: who won with what, when and how long, the placings with Elo, and how it went. */
function MatchDetail() {
  const { matchId } = useParams<{ matchId: string }>();
  const navigate = useNavigate();
  const { currentPlayer, isGuest } = useAuth();
  const [match, setMatch] = useState<RecordedGame | null>(null);
  const [loading, setLoading] = useState(true);
  // Why there is no game to show: it does not exist, or it could not be fetched (offline)
  const [problem, setProblem] = useState<'missing' | 'failed' | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  // Which face of the sheet is up; it keeps its face while it slides away
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [editWith, setEditWith] = useState<{ players: Player[]; decks: Deck[] } | null>(null);
  const today = useMemo(() => new Date(), []);
  const back = useBack(routes.matches());

  // Editing and deleting a game are an admin's, as they are in the admin panel
  const canManage = !isGuest && Boolean(currentPlayer?.is_superuser);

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

  const openMenu = () => {
    setConfirming(false);
    setMenuOpen(true);
  };

  const startEdit = async () => {
    setMenuOpen(false);
    try {
      const [players, decks] = await Promise.all([playerApi.getAll(), deckApi.getAll()]);
      setEditWith({ players, decks });
    } catch (err) {
      console.error('Error loading players and decks:', err);
      showToast('Could not open the game for editing');
    }
  };

  const saveEdit = async (edit: Partial<CreateMatchRequest>) => {
    if (!match?.id) return;
    if (Object.keys(edit).length === 0) {
      setEditWith(null);
      return;
    }
    try {
      const updated = await matchApi.update(match.id, edit);
      setMatch(updated as RecordedGame);
      setEditWith(null);
      showToast('Game updated');
      window.dispatchEvent(new CustomEvent('refreshMatches'));
    } catch (err) {
      console.error('Error updating the game:', err);
      throw new Error(errorDetail(err) ?? 'Could not save the game');
    }
  };

  const deleteGame = async () => {
    if (!match?.id) return;
    setDeleting(true);
    try {
      await matchApi.delete(match.id);
      setMenuOpen(false);
      showToast('Game deleted');
      window.dispatchEvent(new CustomEvent('refreshMatches'));
      navigate(routes.matches(), { replace: true });
    } catch (err) {
      console.error('Error deleting the game:', err);
      showToast(errorDetail(err) ?? 'Could not delete the game');
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <>
        <TopBar onBack={back} />
        <div className="games-loading" role="status" aria-label="Loading">
          <span className="pp-spinner" />
        </div>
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
  const story = buildStory(match);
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
        actions={canManage ? <IconButton icon="more" label="More" variant="scrim" onClick={openMenu} /> : undefined}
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

      {story.length > 0 && (
        <Section title="How it went">
          <GameStory steps={story} />
        </Section>
      )}

      <Sheet open={menuOpen} onClose={() => setMenuOpen(false)} title={confirming ? 'Delete this game?' : undefined} label="Game">
        {confirming ? (
          <div className="games-confirm">
            <Button variant="danger" block onClick={deleteGame} disabled={deleting}>
              Delete game
            </Button>
            <Button variant="secondary" block onClick={() => setMenuOpen(false)} disabled={deleting}>
              Cancel
            </Button>
          </div>
        ) : (
          <>
            <Row className="pl-0" plain leading={<Icon name="edit" size={20} />} title="Edit" onClick={startEdit} />
            <Row className="pl-0" plain leading={<Icon name="close" size={20} />} title="Delete" onClick={() => setConfirming(true)} />
          </>
        )}
      </Sheet>

      {editWith && (
        <MatchForm match={match} players={editWith.players} decks={editWith.decks} onSubmit={saveEdit} onCancel={() => setEditWith(null)} />
      )}
    </>
  );
}

export default MatchDetail;
