import { useState, useEffect, useMemo } from 'react';
import { deckApi, type Deck } from '../../../services/api';
import { isSideways, type SeatRotation } from '@podpal/core';
import { Button, EmptyState, Icon } from '../../../ui';
import { seatScreen } from '../seatLayout';
import SmashHeader from './SmashHeader';
import DeckTile from './DeckTile';
import QuickDeckForm from '../../QuickDeckForm';
import BorrowDeckSelect from './BorrowDeckSelect';
import { deckGridStyle, getGridLayout } from './deckGrid';

interface SmashDeckSelectProps {
  seatNumber: number;
  rotation: SeatRotation; // Which way the seat faces: the screen turns to match
  playerId: string;
  playerName: string;
  assignedDeckIds: string[];
  onSelect: (deck: Deck) => void;
  onBorrowSelect: (deck: Deck, ownerId: string, ownerName: string) => void;
  onBack: () => void;
}

function SmashDeckSelect({
  seatNumber,
  rotation,
  playerId,
  playerName,
  assignedDeckIds,
  onSelect,
  onBorrowSelect,
  onBack,
}: SmashDeckSelectProps) {
  const [decks, setDecks] = useState<Deck[]>([]);
  const [loading, setLoading] = useState(true);
  const [showQuickDeckForm, setShowQuickDeckForm] = useState(false);
  const [showBorrowSelect, setShowBorrowSelect] = useState(false);

  // The screen faces the seat it is for: upside down for the far side, on its end for a short side
  const screen = seatScreen(rotation);
  const upright = isSideways(rotation);

  useEffect(() => {
    loadDecks();
  }, [playerId]);

  const loadDecks = async () => {
    try {
      setLoading(true);
      const allDecks = await deckApi.getAll();
      // Filter to only this player's enabled decks
      const playerDecks = allDecks.filter(
        (d) => d.player_id === playerId && !d.disabled
      );
      // No auto-select for single-deck players: they must still be able to
      // Quick Add or Borrow (e.g. two players swapping decks)
      setDecks(playerDecks);
    } catch (err) {
      console.error('[SmashDeckSelect] Error loading decks:', err);
    } finally {
      setLoading(false);
    }
  };

  // Account for the quick add and borrow tiles in the layout
  const gridLayout = useMemo(() => getGridLayout(decks.length + 2, upright), [decks.length, upright]);

  const handleQuickDeckCreated = (newDeck: Deck) => {
    // Add to local state and auto-select
    setDecks([...decks, newDeck]);
    setShowQuickDeckForm(false);
    // Auto-select the newly created deck
    onSelect(newDeck);
  };

  return (
    <div className={`play-picker ${screen.host}`}>
      <div
        className={`play-picker__screen ${screen.content.className}`}
        style={screen.content.style}
      >
        <SmashHeader title={`${playerName}'s deck`} onBack={onBack} />

        <div className="play-picker__body">
          {loading ? (
            <span className="pp-spinner play-picker__wait" role="status" aria-label="Loading" />
          ) : decks.length === 0 ? (
            <EmptyState icon="deck" title="No decks" className="play-picker__empty">
              <div className="play-picker__empty-actions">
                <Button size="s" icon="plus" onClick={() => setShowQuickDeckForm(true)}>
                  Quick add
                </Button>
                <Button size="s" variant="secondary" icon="users" onClick={() => setShowBorrowSelect(true)}>
                  Borrow
                </Button>
              </div>
            </EmptyState>
          ) : (
            <div className="play-decks" style={deckGridStyle(gridLayout)}>
              {decks.map((deck) => (
                // Own decks another seat is already playing (lent out) are greyed out
                <DeckTile key={deck.id} deck={deck} onSelect={onSelect} taken={assignedDeckIds.includes(deck.id!)} />
              ))}
              <button type="button" className="play-deck play-deck--add" onClick={() => setShowQuickDeckForm(true)}>
                <Icon name="plus" size={28} />
                <span>Quick add</span>
              </button>
              <button type="button" className="play-deck play-deck--add" onClick={() => setShowBorrowSelect(true)}>
                <Icon name="users" size={28} />
                <span>Borrow</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Quick deck form */}
      {showQuickDeckForm && (
        <QuickDeckForm
          targetPlayerId={playerId}
          targetPlayerName={playerName}
          onSubmit={handleQuickDeckCreated}
          onCancel={() => setShowQuickDeckForm(false)}
        />
      )}

      {showBorrowSelect && (
        <BorrowDeckSelect
          seatNumber={seatNumber}
          rotation={rotation}
          currentPlayerId={playerId}
          assignedDeckIds={assignedDeckIds}
          onSelect={(deck, ownerId, ownerName) => {
            setShowBorrowSelect(false);
            onBorrowSelect(deck, ownerId, ownerName);
          }}
          onBack={() => setShowBorrowSelect(false)}
        />
      )}
    </div>
  );
}

export default SmashDeckSelect;
