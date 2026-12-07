import { useState, useEffect, useMemo } from 'react';
import { deckApi, type Deck } from '../../../services/api';
import { isSideways, type SeatRotation } from '@podpal/core';
import { Button, EmptyState, Icon } from '../../../ui';
import { seatScreen } from '../seatLayout';
import SmashHeader from './SmashHeader';
import DeckTile from './DeckTile';
import QuickDeckForm from '../../QuickDeckForm';
import BorrowDeckSelect from './BorrowDeckSelect';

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

// Calculate optimal grid layout based on deck count
// Goal: fill the screen with no scrolling
// `upright` is a screen stood on its end (a short-side seat): the same grid the other way round
export function getGridLayout(deckCount: number, upright = false): { cols: number; rows: number } {
  const wide = (() => {
    if (deckCount <= 2) return { cols: 2, rows: 1 };
    if (deckCount <= 4) return { cols: 2, rows: 2 };
    if (deckCount <= 6) return { cols: 3, rows: 2 };
    if (deckCount <= 8) return { cols: 4, rows: 2 };
    if (deckCount <= 9) return { cols: 3, rows: 3 };
    if (deckCount <= 12) return { cols: 4, rows: 3 };
    // For larger counts, allow some scrolling but keep reasonable tile sizes
    return { cols: 4, rows: Math.ceil(deckCount / 4) };
  })();
  return upright ? { cols: wide.rows, rows: wide.cols } : wide;
}

/** The inline grid tracks for a picker's decks */
export function deckGridStyle(layout: { cols: number; rows: number }) {
  return {
    gridTemplateColumns: `repeat(${layout.cols}, minmax(0, 1fr))`,
    gridTemplateRows: `repeat(${layout.rows}, minmax(0, 1fr))`,
  };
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
