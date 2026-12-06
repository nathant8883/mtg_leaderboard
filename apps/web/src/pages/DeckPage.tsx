import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';

import DecklistModal from '../components/DecklistModal';
import { useAuth } from '../contexts/AuthContext';
import { routes } from '../routes';
import { deckApi, type Deck } from '../services/api';
import { NotFound } from './NotFound';

/**
 * PLACEHOLDER for the stats team. A deck at its own address, drawn by today's decklist modal
 * (list, stats, bracket, history, linking and unlinking). The deck page of the design replaces
 * it and reads its tab from `?tab=` with `tabFrom(search, DECK_TABS)`.
 */
export function DeckPage() {
  const { deckId } = useParams<{ deckId: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const { currentPlayer } = useAuth();
  const [deck, setDeck] = useState<Deck | null>(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    if (!deckId) return;
    let stale = false;
    setDeck(null);
    setMissing(false);
    deckApi
      .getById(deckId)
      .then((data) => {
        if (!stale) setDeck(data);
      })
      .catch((err) => {
        console.error('Error loading deck:', err);
        if (!stale) setMissing(true);
      });
    return () => {
      stale = true;
    };
  }, [deckId]);

  if (!deckId || missing) return <NotFound />;
  if (!deck) return null;

  // Back to where it was opened from; opened cold, to its owner's page
  const close = () => (location.key === 'default' ? navigate(routes.player(deck.player_id), { replace: true }) : navigate(-1));

  return <DecklistModal deckId={deckId} deckName={deck.name} isOwner={deck.player_id === currentPlayer?.id} onClose={close} />;
}
