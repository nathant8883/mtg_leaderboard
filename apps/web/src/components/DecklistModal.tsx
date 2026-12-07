import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';

import { routes } from '../routes';

interface DecklistModalProps {
  deckId: string;
  deckName: string;
  isOwner: boolean;
  onClose: () => void;
  onChanged?: () => void;
}

/**
 * A deck's list used to open in this dialog. It is the deck's own page now (pages/DeckPage);
 * this is what is left for the screens that still mount the dialog, and sends them there.
 * Delete it once nothing imports it.
 */
function DecklistModal({ deckId, onClose }: DecklistModalProps) {
  const navigate = useNavigate();

  useEffect(() => {
    navigate(routes.deck(deckId));
    onClose();
    // Once, when it is mounted
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return null;
}

export default DecklistModal;
