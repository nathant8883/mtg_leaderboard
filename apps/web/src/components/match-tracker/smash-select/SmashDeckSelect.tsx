import { useState, useEffect, useMemo } from 'react';
import { deckApi, type Deck } from '../../../services/api';
import { isSideways, type SeatRotation } from '@podpal/core';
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
// Goal: Fill screen with no scrolling, Smash Bros style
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

  // Account for the "+" quick add tile in layout
  const gridLayout = useMemo(() => getGridLayout(decks.length + 2, upright), [decks.length, upright]);

  const handleQuickDeckCreated = (newDeck: Deck) => {
    // Add to local state and auto-select
    setDecks([...decks, newDeck]);
    setShowQuickDeckForm(false);
    // Auto-select the newly created deck
    onSelect(newDeck);
  };

  return (
    <div className={`smash-screen smash-slide-in ${screen.host}`}>
      <div
        className={`smash-screen-content ${screen.content.className}`}
        style={screen.content.style}
      >
        <SmashHeader
          seatNumber={seatNumber}
          title={playerName}
          subtitle="Choose Deck"
          onBack={onBack}
        />

        <div className="smash-deck-grid-container">
          {loading ? (
            <div className="smash-loading">
              <div className="smash-loading-spinner" />
              <div className="smash-loading-text">Loading decks...</div>
            </div>
          ) : decks.length === 0 ? (
            <div className="smash-empty">
              <div className="smash-empty-icon">🎴</div>
              <div className="smash-empty-title">No decks found</div>
              <div className="smash-empty-subtitle">
                {playerName} doesn't have any decks yet
              </div>
              <button
                className="smash-quick-add-button"
                onClick={() => setShowQuickDeckForm(true)}
              >
                + Quick Add Deck
              </button>
              <button
                className="smash-quick-add-button"
                onClick={() => setShowBorrowSelect(true)}
              >
                ⇄ Borrow a Deck
              </button>
            </div>
          ) : (
            <div
              className="smash-deck-grid"
              style={{
                gridTemplateColumns: `repeat(${gridLayout.cols}, 1fr)`,
                gridTemplateRows: `repeat(${gridLayout.rows}, 1fr)`,
              }}
            >
              {decks.map((deck, index) => {
                // Grey out own decks another seat is already playing (lent out)
                const isAssigned = assignedDeckIds.includes(deck.id!);
                return (
                  <div
                    key={deck.id}
                    className="smash-borrow-tile-wrap"
                    style={{ opacity: isAssigned ? 0.3 : 1, pointerEvents: isAssigned ? 'none' : 'auto' }}
                  >
                    <DeckTile
                      deck={deck}
                      onSelect={onSelect}
                      animationDelay={index * 50}
                    />
                  </div>
                );
              })}
              {/* Quick Add Deck tile */}
              <button
                className="smash-deck-tile smash-quick-add-tile"
                style={{ animationDelay: `${decks.length * 50}ms` }}
                onClick={() => setShowQuickDeckForm(true)}
              >
                <div className="smash-quick-add-content">
                  <span className="smash-quick-add-icon">+</span>
                  <span className="smash-quick-add-label">Quick Add</span>
                </div>
              </button>
              {/* Borrow Deck tile */}
              <button
                className="smash-deck-tile smash-quick-add-tile"
                style={{ animationDelay: `${(decks.length + 1) * 50}ms` }}
                onClick={() => setShowBorrowSelect(true)}
              >
                <div className="smash-quick-add-content">
                  <span className="smash-quick-add-icon">⇄</span>
                  <span className="smash-quick-add-label">Borrow</span>
                </div>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Quick Deck Form Modal */}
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
