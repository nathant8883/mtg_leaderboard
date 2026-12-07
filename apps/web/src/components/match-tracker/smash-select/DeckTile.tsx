import { useState } from 'react';
import type { Deck } from '../../../services/api';
import { IdentityBar, ManaPips } from '../../../ui';

interface DeckTileProps {
  deck: Deck;
  onSelect: (deck: Deck) => void;
  /** Another seat is already playing it */
  taken?: boolean;
}

/** A deck in a picker: its commander's art, its colours, its name. Fills the cell it is given. */
function DeckTile({ deck, onSelect, taken }: DeckTileProps) {
  const [failed, setFailed] = useState<string | null>(null);
  const art = deck.commander_image_url && failed !== deck.commander_image_url ? deck.commander_image_url : null;

  return (
    <button type="button" className="play-deck" data-theme="night" disabled={taken} onClick={() => onSelect(deck)}>
      {art ? <img className="play-deck__art" src={art} alt="" draggable={false} onError={() => setFailed(art)} /> : null}
      <span className="play-deck__scrim" />
      {deck.colors.length > 0 ? <ManaPips colors={deck.colors} className="play-deck__pips" /> : null}
      <span className="play-deck__words">
        <span className="play-deck__name">{deck.name}</span>
        <span className="play-deck__commander">{deck.commander}</span>
      </span>
      <IdentityBar colors={deck.colors} flush className="play-deck__identity" />
    </button>
  );
}

export default DeckTile;
