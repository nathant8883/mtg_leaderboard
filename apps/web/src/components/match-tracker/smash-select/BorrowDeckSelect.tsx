import { useState, useEffect } from 'react';
import { deckApi, playerApi, type Deck, type Player } from '../../../services/api';
import { isSideways, type SeatRotation } from '@podpal/core';
import { EmptyState } from '../../../ui';
import { seatScreen } from '../seatLayout';
import SmashHeader from './SmashHeader';
import DeckTile from './DeckTile';
import PlayerTile from './PlayerTile';
import { deckGridStyle, getGridLayout } from './SmashDeckSelect';

interface BorrowDeckSelectProps {
  seatNumber: number;
  rotation: SeatRotation;
  currentPlayerId: string;
  assignedDeckIds: string[];
  onSelect: (deck: Deck, ownerId: string, ownerName: string) => void;
  onBack: () => void;
}

interface DeckOwner {
  player: Player;
  decks: Deck[];
}

function BorrowDeckSelect({
  rotation,
  currentPlayerId,
  assignedDeckIds,
  onSelect,
  onBack,
}: BorrowDeckSelectProps) {
  const [owners, setOwners] = useState<DeckOwner[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedOwner, setSelectedOwner] = useState<DeckOwner | null>(null);

  const screen = seatScreen(rotation);
  const upright = isSideways(rotation);

  useEffect(() => {
    loadDecks();
  }, [currentPlayerId]);

  const loadDecks = async () => {
    try {
      setLoading(true);
      const [allDecks, allPlayers] = await Promise.all([
        deckApi.getAll(),
        playerApi.getAll(),
      ]);

      const decksByOwner = new Map<string, Deck[]>();
      for (const deck of allDecks) {
        if (deck.player_id === currentPlayerId || deck.disabled) continue;
        if (!decksByOwner.has(deck.player_id)) decksByOwner.set(deck.player_id, []);
        decksByOwner.get(deck.player_id)!.push(deck);
      }

      const result: DeckOwner[] = allPlayers
        .filter(p => p.id && decksByOwner.has(p.id))
        .map(p => ({ player: p, decks: decksByOwner.get(p.id!)! }))
        .sort((a, b) => a.player.name.localeCompare(b.player.name));

      setOwners(result);
    } catch (err) {
      console.error('[BorrowDeckSelect] Error loading decks:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleOwnerSelect = (player: Player) => {
    const owner = owners.find(o => o.player.id === player.id);
    if (owner) setSelectedOwner(owner);
  };

  const renderOwnerStep = () => (
    <>
      <SmashHeader title="Borrow from" onBack={onBack} />

      {loading ? (
        <div className="play-picker__body">
          <span className="pp-spinner play-picker__wait" role="status" aria-label="Loading" />
        </div>
      ) : owners.length === 0 ? (
        <div className="play-picker__body">
          <EmptyState icon="deck" title="No decks to borrow" className="play-picker__empty" />
        </div>
      ) : (
        <div className="play-people">
          {owners.map((owner) => (
            <PlayerTile key={owner.player.id} player={owner.player} onSelect={handleOwnerSelect} />
          ))}
        </div>
      )}
    </>
  );

  const renderDeckStep = (owner: DeckOwner) => (
    <>
      <SmashHeader title={`${owner.player.name}'s decks`} onBack={() => setSelectedOwner(null)} />

      <div className="play-picker__body">
        <div className="play-decks" style={deckGridStyle(getGridLayout(owner.decks.length, upright))}>
          {owner.decks.map((deck) => (
            <DeckTile
              key={deck.id}
              deck={deck}
              onSelect={() => onSelect(deck, owner.player.id!, owner.player.name)}
              taken={assignedDeckIds.includes(deck.id!)}
            />
          ))}
        </div>
      </div>
    </>
  );

  return (
    <div className={`play-picker ${screen.host}`}>
      <div
        className={`play-picker__screen ${screen.content.className}`}
        style={screen.content.style}
      >
        {selectedOwner ? renderDeckStep(selectedOwner) : renderOwnerStep()}
      </div>
    </div>
  );
}

export default BorrowDeckSelect;
