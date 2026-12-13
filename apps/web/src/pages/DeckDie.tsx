import { dieOf, type DieId } from '@podpal/core';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';

import { DiePreview, DieRails, DieSeat, RestingDie } from '../components/me/DicePicker';
import { useLoad } from '../components/pod-dynamics/useLoad';
import { useAuth } from '../contexts/AuthContext';
import { usePod } from '../contexts/PodContext';
import { routes } from '../routes';
import { deckApi, type Deck } from '../services/api';
import { podKey } from '../services/queryCache';
import { Group, Icon, LoadFailed, Loading, Row, showToast, TopBar } from '../ui';

/**
 * Die: the die a deck rolls for first player, picked by its owner. Its own die rolls whoever
 * plays the deck; without one it rolls the player's. A deck's own die is a Plus pick, and one
 * already set stays.
 */
export function DeckDie() {
  const { deckId = '' } = useParams<{ deckId: string }>();
  const navigate = useNavigate();
  const { currentPlayer } = useAuth();
  const { currentPod } = usePod();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState<DieId | null>(null);
  const [saving, setSaving] = useState(false);

  // The same answer the deck page keeps, so the two show one die
  const deck = useLoad(() => deckApi.getById(deckId), [deckId], 'deck');
  const back = () => navigate(routes.deck(deckId), { replace: true });

  if (deck.loading) {
    return (
      <>
        <TopBar onBack={back} />
        <Loading className="min-h-0 py-10" />
      </>
    );
  }
  if (deck.failed || !deck.data || !currentPlayer) {
    return (
      <>
        <TopBar onBack={back} />
        <LoadFailed onRetry={deck.retry} className="mt-5" />
      </>
    );
  }
  const found = deck.data;
  if (found.player_id !== currentPlayer.id) return <Navigate to={routes.deck(deckId)} replace />;

  const own = found.dice ? dieOf(found.dice) : null;
  const mine = dieOf(currentPlayer.dice);
  const hasPlus = currentPlayer.has_plus === true;
  const locked = (die: DieId) => !hasPlus && die !== own;

  const save = async (dice: DieId | null) => {
    try {
      const updated = await deckApi.setDice(deckId, dice);
      queryClient.setQueryData<Deck>(podKey(currentPod?.id, 'load', 'deck', deckId), updated);
      setOpen(null);
    } catch {
      showToast("Couldn't save");
    }
  };

  return (
    <>
      <TopBar onBack={back} />
      <h1 className="type-display-l text-text-primary">Die</h1>

      <DieSeat name={currentPlayer.name} deck={found.name} die={own ?? mine} />

      <Group className="mt-5">
        <Row
          className="me-dierow"
          leading={
            <span className="me-dierow__well">
              <RestingDie die={mine} size={28} className="me-dierow__art" />
            </span>
          }
          title="Your die"
          trailing={own ? null : <span className="me-dierow__on type-label text-accent"><Icon name="check" size={14} />On</span>}
          onClick={
            own && !saving
              ? async () => {
                  setSaving(true);
                  await save(null);
                  setSaving(false);
                }
              : undefined
          }
        />
      </Group>

      <DieRails current={own} locked={locked} onOpen={setOpen} />

      <DiePreview die={open} current={own} locked={open != null && locked(open)} onClose={() => setOpen(null)} onUse={save} />
    </>
  );
}
