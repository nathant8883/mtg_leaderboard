import { useState, useEffect, type KeyboardEvent } from 'react';
import { playerApi, deckApi, eventApi, type Player, type Deck, type DraftDeck } from '../../services/api';
import type { PlayerSlot, LayoutType } from '../../pages/MatchTracker';
import { seatGeometry, seatGridTracks, seatRotation, type Facing } from '@podpal/core';
import { SmashPlayerSelect, SmashDeckSelect } from './smash-select';
import { seatScreen, seatTile } from './seatLayout';
import { getCachedPodMemberIds } from '../../contexts/PodContext';
import { Button, Icon, IconButton, Input, ManaPips, TextField, showToast } from '../../ui';

const DRAFT_COLORS = ['W', 'U', 'B', 'R', 'G'] as const;
const COLOR_NAMES: Record<(typeof DRAFT_COLORS)[number], string> = { W: 'White', U: 'Blue', B: 'Black', R: 'Red', G: 'Green' };

interface PlayerAssignmentProps {
  playerCount: number;
  players: PlayerSlot[];
  layout: LayoutType;
  /** Which way the seats face. Across (the default) is the layout this step has always had */
  facing?: Facing;
  onComplete: (players: PlayerSlot[]) => void;
  onBack: () => void;
  allowedPlayerIds?: string[];
  hideGuestOption?: boolean;
  onDeckSelected?: (playerId: string, deckId: string) => void;
  isDraft?: boolean;
  gameMode?: 'commander' | 'limited';
  eventId?: string;
  draftDecks?: DraftDeck[];
  onDraftDeckRegistered?: (deck: DraftDeck) => void;
}

// Selection flow state machine
type SelectionPhase =
  | { type: 'grid' }
  | { type: 'player-select'; position: number }
  | { type: 'guest-name'; position: number }
  | { type: 'deck-select'; position: number; playerId: string; playerName: string; killMessages?: string[] };

function PlayerAssignment({ playerCount, players: initialPlayers, facing = 'across', onComplete, onBack, allowedPlayerIds, hideGuestOption, onDeckSelected, isDraft, eventId, draftDecks, onDraftDeckRegistered }: PlayerAssignmentProps) {
  const [players, setPlayers] = useState<PlayerSlot[]>(initialPlayers);
  const [selectionPhase, setSelectionPhase] = useState<SelectionPhase>({ type: 'grid' });
  const [availablePlayers, setAvailablePlayers] = useState<Player[]>([]);
  const [playersLoaded, setPlayersLoaded] = useState(false);
  const [guestName, setGuestName] = useState('');
  const [creatingGuest, setCreatingGuest] = useState(false);

  // Draft deck state
  const [draftDeckNames, setDraftDeckNames] = useState<Record<string, string>>({});
  const [draftDeckColors, setDraftDeckColors] = useState<Record<string, string[]>>({});

  // Initialize draft deck state from existing draftDecks prop
  useEffect(() => {
    if (draftDecks && draftDecks.length > 0) {
      const names: Record<string, string> = {};
      const colors: Record<string, string[]> = {};
      draftDecks.forEach(deck => {
        names[deck.player_id] = deck.name;
        colors[deck.player_id] = deck.colors || [];
      });
      setDraftDeckNames(names);
      setDraftDeckColors(colors);
    }
  }, [draftDecks]);

  // The table, laid out from seatGeometry at every facing: each seat is placed and turned as
  // one piece, so it reads upright from where its player sits. Facing across that is the top
  // row at 180° (2 players: position 1; 3-4 players: positions 1-2; 5-6 players: positions 1-3).
  const geometry = seatGeometry(playerCount, facing);
  const getRotationForPosition = (position: number) => seatRotation(geometry, position);

  useEffect(() => {
    loadPlayers();
  }, []);

  const loadPlayers = async () => {
    try {
      const data = await playerApi.getAll();

      // First filter: allowedPlayerIds (event-specific scoping)
      let filtered = allowedPlayerIds
        ? data.filter(p => p.id && allowedPlayerIds.includes(p.id))
        : data;

      // Second filter: pod member IDs (offline safety net)
      const cachedMemberIds = getCachedPodMemberIds();
      if (cachedMemberIds && !allowedPlayerIds) {
        filtered = filtered.filter(p => p.id && cachedMemberIds.includes(p.id));
      }

      setAvailablePlayers(filtered);
      setPlayersLoaded(true);

      // Preload commander images for faster deck selection
      const allDecks = await deckApi.getAll();
      const imageUrls = allDecks
        .map((d) => d.commander_image_url)
        .filter(Boolean) as string[];
      preloadImages(imageUrls);
    } catch (err) {
      console.error('[PlayerAssignment] Error loading players:', err);
    } finally {
      setPlayersLoaded(true);
    }
  };

  // Preload images in the background
  const preloadImages = (urls: string[]) => {
    urls.forEach((url) => {
      const img = new Image();
      img.src = url;
    });
  };

  const handleSlotClick = (position: number) => {
    // Check if slot is disabled (filled slots count reached playerCount)
    const filledCount = players.filter(p => p.playerId !== null).length;
    const slot = players[position - 1];

    // If this slot is empty and we've already filled the required number of players, don't allow selection
    if (!slot.playerId && filledCount >= playerCount) {
      return; // Slot is disabled
    }

    setSelectionPhase({ type: 'player-select', position });
  };

  const handlePlayerSelect = (player: Player) => {
    if (selectionPhase.type !== 'player-select') return;

    if (isDraft) {
      // In draft mode, assign player to slot and go back to grid
      // Draft deck is configured inline on the slot
      const position = selectionPhase.position;
      const updatedPlayers = [...players];
      updatedPlayers[position - 1] = {
        position,
        playerId: player.id!,
        playerName: player.name,
        deckId: `draft-${player.id}`,
        deckName: draftDeckNames[player.id!] || 'Draft Deck',
        commanderName: '',
        commanderImageUrl: '',
        isGuest: false,
        killMessages: player.kill_messages,
      };
      setPlayers(updatedPlayers);
      setSelectionPhase({ type: 'grid' });
    } else {
      // Show deck selector for regular players
      setSelectionPhase({
        type: 'deck-select',
        position: selectionPhase.position,
        playerId: player.id!,
        playerName: player.name,
        killMessages: player.kill_messages,
      });
    }
  };

  const handleGuestClick = () => {
    if (selectionPhase.type !== 'player-select') return;
    setGuestName('');
    setSelectionPhase({ type: 'guest-name', position: selectionPhase.position });
  };

  const handleGuestCreate = async (position: number) => {
    if (!guestName.trim()) return;

    try {
      setCreatingGuest(true);
      const guestPlayer = await playerApi.createGuest(guestName.trim());

      // Update slot with guest player (no deck)
      const updatedPlayers = [...players];
      updatedPlayers[position - 1] = {
        position,
        playerId: guestPlayer.id!,
        playerName: guestPlayer.name,
        deckId: null,
        deckName: 'Guest Deck',
        commanderName: 'Unknown Commander',
        commanderImageUrl: '',
        isGuest: true,
      };
      setPlayers(updatedPlayers);
      setSelectionPhase({ type: 'grid' });
    } catch (err) {
      console.error('Error creating guest:', err);
      showToast("Couldn't add the guest");
    } finally {
      setCreatingGuest(false);
    }
  };

  const handleDeckSelect = (deck: Deck) => {
    if (selectionPhase.type !== 'deck-select') return;

    const { position, playerId, playerName, killMessages } = selectionPhase;
    const updatedPlayers = [...players];
    updatedPlayers[position - 1] = {
      position,
      playerId,
      playerName,
      deckId: deck.id!,
      deckName: deck.name,
      commanderName: deck.commander,
      commanderImageUrl: deck.commander_image_url || '',
      isGuest: false,
      killMessages,
    };
    setPlayers(updatedPlayers);
    setSelectionPhase({ type: 'grid' });
    if (onDeckSelected && playerId && deck.id) {
      onDeckSelected(playerId, deck.id);
    }
  };

  const handleBorrowSelect = (deck: Deck, ownerId: string, ownerName: string) => {
    if (selectionPhase.type !== 'deck-select') return;

    const { position, playerId, playerName, killMessages } = selectionPhase;
    const updatedPlayers = [...players];
    updatedPlayers[position - 1] = {
      position,
      playerId,
      playerName,
      deckId: deck.id!,
      deckName: deck.name,
      commanderName: deck.commander,
      commanderImageUrl: deck.commander_image_url || '',
      isGuest: false,
      killMessages,
      borrowedFromPlayerId: ownerId,
      borrowedFromPlayerName: ownerName,
    };
    setPlayers(updatedPlayers);
    setSelectionPhase({ type: 'grid' });
    if (onDeckSelected && playerId && deck.id) {
      onDeckSelected(playerId, deck.id);
    }
  };

  const handleStartGame = async () => {
    if (isDraft && eventId) {
      // Update player slots with latest draft deck info before completing
      const updatedPlayers = players.map(player => {
        if (!player.playerId) return player;
        return {
          ...player,
          deckId: `draft-${player.playerId}`,
          deckName: draftDeckNames[player.playerId] || 'Draft Deck',
          commanderName: '',
          commanderImageUrl: '',
        };
      });
      setPlayers(updatedPlayers);

      // Register draft decks via API before proceeding
      const activePlayers = updatedPlayers.filter(p => p.playerId !== null);
      for (const player of activePlayers) {
        if (!player.playerId) continue;
        const deckName = draftDeckNames[player.playerId] || 'Draft Deck';
        const colors = draftDeckColors[player.playerId] || [];
        try {
          await eventApi.registerDraftDeck(eventId, {
            player_id: player.playerId,
            name: deckName,
            colors,
          });
          onDraftDeckRegistered?.({
            player_id: player.playerId,
            name: deckName,
            colors,
          });
        } catch (err) {
          console.error('Failed to register draft deck:', err);
        }
      }

      onComplete(updatedPlayers);
    } else {
      onComplete(players);
    }
  };

  // Decks in use by other seats (the seat being edited is excluded so its
  // current deck can be re-picked)
  const editingPosition = selectionPhase.type === 'grid' ? null : selectionPhase.position;
  const assignedDeckIds = players
    .filter(p => p.deckId && p.position !== editingPosition)
    .map(p => p.deckId!);

  const filledCount = players.filter(p => p.playerId !== null).length;
  const allSlotsFilled = filledCount >= playerCount;

  const pressSeat = (position: number) => (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      handleSlotClick(position);
    }
  };

  return (
    <div className="play-seats">
      {/* The middle of the table: back to New game, and GO once every seat is taken */}
      <div className="play-hub">
        <IconButton icon="back" label="Back" size="s" className="play-hub__back" onClick={onBack} />
        {allSlotsFilled ? (
          <button type="button" className="play-hub__disc play-hub__disc--go" onClick={handleStartGame}>
            GO
          </button>
        ) : (
          <span className="play-hub__disc">
            <span className="play-knot" />
          </span>
        )}
      </div>

      {/* The seats, laid out as the game will have them */}
      <div className="play-table" style={{ gridTemplateColumns: seatGridTracks(geometry) }}>
        {players.map((slot) => {
          const place = geometry.slots.find((seat) => seat.position === slot.position);
          if (!place) return null;
          // Once every player has a seat the spare slot of an odd table stays empty
          const isDisabled = !slot.playerId && allSlotsFilled;

          return (
            <div
              key={slot.position}
              className={`play-seat${slot.playerId ? ' play-seat--taken' : ''}${isDisabled ? ' play-seat--off' : ''}`}
              style={seatTile(geometry, place)}
              role="button"
              tabIndex={isDisabled ? -1 : 0}
              aria-disabled={isDisabled || undefined}
              aria-label={slot.playerId ? undefined : `Seat ${slot.position}: add player`}
              onClick={() => handleSlotClick(slot.position)}
              onKeyDown={pressSeat(slot.position)}
            >
              {slot.playerId ? (
                <>
                  <div className="play-seat__name">{slot.playerName}</div>
                  {isDraft ? (
                    <div className="play-seat__draft" onClick={(e) => e.stopPropagation()}>
                      <Input
                        className="h-9"
                        aria-label="Deck name"
                        placeholder="Deck name"
                        value={draftDeckNames[slot.playerId] || ''}
                        onChange={(e) => setDraftDeckNames(prev => ({ ...prev, [slot.playerId!]: e.target.value }))}
                      />
                      <div className="play-seat__colors">
                        {DRAFT_COLORS.map(color => {
                          const isSelected = (draftDeckColors[slot.playerId!] || []).includes(color);
                          return (
                            <button
                              key={color}
                              type="button"
                              className="play-seat__color"
                              aria-label={COLOR_NAMES[color]}
                              aria-pressed={isSelected}
                              onClick={() => {
                                setDraftDeckColors(prev => {
                                  const current = prev[slot.playerId!] || [];
                                  return {
                                    ...prev,
                                    [slot.playerId!]: current.includes(color) ? current.filter(c => c !== color) : [...current, color]
                                  };
                                });
                              }}
                            >
                              <ManaPips colors={[color]} size={22} />
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="play-seat__deck">{slot.isGuest ? 'Guest' : slot.deckName}</div>
                      {slot.borrowedFromPlayerName && (
                        <div className="play-seat__note">Borrowed from {slot.borrowedFromPlayerName}</div>
                      )}
                    </>
                  )}
                </>
              ) : (
                <>
                  <Icon name="plus" size={28} />
                  <div className="play-seat__add">Add player</div>
                </>
              )}
            </div>
          );
        })}
      </div>

      {/* Player picker */}
      {selectionPhase.type === 'player-select' && (
        <SmashPlayerSelect
          seatNumber={selectionPhase.position}
          rotation={getRotationForPosition(selectionPhase.position)}
          availablePlayers={availablePlayers}
          loading={!playersLoaded}
          assignedPlayers={players}
          onSelect={handlePlayerSelect}
          onGuestClick={handleGuestClick}
          onBack={() => setSelectionPhase({ type: 'grid' })}
          hideGuestOption={hideGuestOption}
        />
      )}

      {/* Deck picker */}
      {selectionPhase.type === 'deck-select' && (
        <SmashDeckSelect
          seatNumber={selectionPhase.position}
          rotation={getRotationForPosition(selectionPhase.position)}
          playerId={selectionPhase.playerId}
          playerName={selectionPhase.playerName}
          assignedDeckIds={assignedDeckIds}
          onSelect={handleDeckSelect}
          onBorrowSelect={handleBorrowSelect}
          onBack={() => setSelectionPhase({ type: 'player-select', position: selectionPhase.position })}
        />
      )}

      {/* A guest's name, turned to the seat it is for */}
      {selectionPhase.type === 'guest-name' && (() => {
        const screen = seatScreen(getRotationForPosition(selectionPhase.position));
        return (
          <div className={`play-dialog ${screen.host}`}>
            <div className={`play-dialog__turn ${screen.content.className}`} style={screen.content.style}>
              <form
                className="play-dialog__card"
                onSubmit={(e) => {
                  e.preventDefault();
                  handleGuestCreate(selectionPhase.position);
                }}
              >
                <h2>Guest</h2>
                <TextField
                  label="Name"
                  value={guestName}
                  onChange={(e) => setGuestName(e.target.value)}
                  autoFocus
                  autoComplete="off"
                />
                <div className="play-sheet-actions">
                  <Button
                    variant="secondary"
                    onClick={() => setSelectionPhase({ type: 'player-select', position: selectionPhase.position })}
                  >
                    Back
                  </Button>
                  <Button type="submit" disabled={!guestName.trim() || creatingGuest}>
                    Continue
                  </Button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}
    </div>
  );
}

export default PlayerAssignment;
