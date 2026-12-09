import { useState, useEffect, type FormEvent } from 'react';
import { deckApi, type Deck } from '../services/api';
import { ArtThumb, Button, Field, IconButton, Input, ManaPips, SheetActions, TextField } from '../ui';
import CommanderAutocomplete from './CommanderAutocomplete';
import { usePortraitForm } from '../hooks/useOrientationLock';

// Detect if we're in landscape mobile mode
// Most phones in landscape are under 1000px wide, tablets can be larger
const isLandscapeMobile = () =>
  window.innerWidth > window.innerHeight && window.innerHeight < 500;

interface QuickDeckFormProps {
  targetPlayerId: string;
  targetPlayerName: string;
  onSubmit: (deck: Deck) => void;
  onCancel: () => void;
}

/** A deck made on the spot for a player at the table: a name and a commander, typed with the phone upright. */
function QuickDeckForm({ targetPlayerId, targetPlayerName, onSubmit, onCancel }: QuickDeckFormProps) {
  const [name, setName] = useState('');
  const [commander, setCommander] = useState('');
  const [commanderImageUrl, setCommanderImageUrl] = useState('');
  const [colors, setColors] = useState<string[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [isLandscape, setIsLandscape] = useState(isLandscapeMobile);
  // Typed with the phone upright where it can be turned (see usePortraitForm)
  usePortraitForm();

  // Update landscape state on resize/orientation change
  useEffect(() => {
    const handleResize = () => setIsLandscape(isLandscapeMobile());
    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', handleResize);
    };
  }, []);

  const handleCommanderChange = (
    commanderName: string,
    imageUrl?: string,
    colorIdentity?: string[]
  ) => {
    setCommander(commanderName);
    if (imageUrl) setCommanderImageUrl(imageUrl);
    if (colorIdentity) setColors(colorIdentity);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();

    if (!name.trim()) {
      setError('Deck name is required');
      return;
    }

    if (!commander.trim()) {
      setError('Commander is required');
      return;
    }

    setError('');
    setIsSubmitting(true);

    try {
      const newDeck = await deckApi.createQuick(targetPlayerId, name.trim(), commander.trim());
      onSubmit(newDeck);
    } catch (err) {
      const failure = err as { response?: { data?: { detail?: string } }; message?: string } | null;
      const errorMessage = failure?.response?.data?.detail || failure?.message || 'Failed to create deck';
      setError(errorMessage);
      setIsSubmitting(false);
    }
  };

  const title = `Deck for ${targetPlayerName}`;

  // A phone on its side: one bar across the top, clear of the keyboard
  if (isLandscape) {
    return (
      <div className="play-quickdeck" onClick={onCancel}>
        <form onSubmit={handleSubmit} className="play-quickdeck__bar" onClick={(e) => e.stopPropagation()}>
          <div className="play-quickdeck__head">
            <h2>{title}</h2>
            <IconButton icon="close" label="Close" variant="plain" size="s" onClick={onCancel} />
          </div>

          <div className="play-quickdeck__row">
            <Input
              className="flex-1 min-w-0"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Deck name"
              aria-label="Deck name"
              disabled={isSubmitting}
              autoFocus
            />
            <div className="play-quickdeck__commander">
              <CommanderAutocomplete
                value={commander}
                onChange={handleCommanderChange}
                disabled={isSubmitting}
                dropdownDirection="down"
              />
            </div>
            <Button type="submit" className="h-12" disabled={isSubmitting}>
              Create
            </Button>
          </div>

          {error ? (
            <div className="play-quickdeck__error" role="alert">
              {error}
            </div>
          ) : null}
        </form>
      </div>
    );
  }

  // Upright or on a big screen: a card in the middle
  return (
    <div className="play-quickdeck play-quickdeck--card" onClick={onCancel}>
      <form onSubmit={handleSubmit} className="play-dialog__card" onClick={(e) => e.stopPropagation()}>
        <div className="play-quickdeck__head">
          <h2>{title}</h2>
          <IconButton icon="close" label="Close" variant="plain" size="s" onClick={onCancel} />
        </div>

        <TextField
          label="Deck name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          disabled={isSubmitting}
          autoFocus
        />

        <Field label="Commander">
          <CommanderAutocomplete value={commander} onChange={handleCommanderChange} disabled={isSubmitting} />
        </Field>

        {commanderImageUrl ? (
          <div className="play-quickdeck__picked">
            <ArtThumb src={commanderImageUrl} width={60} height={44} />
            <div className="min-w-0">
              <div className="type-title truncate">{commander}</div>
              {colors.length > 0 ? <ManaPips colors={colors} /> : null}
            </div>
          </div>
        ) : null}

        {error ? (
          <div className="play-quickdeck__error" role="alert">
            {error}
          </div>
        ) : null}

        <SheetActions>
          <Button variant="secondary" onClick={onCancel} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button type="submit" disabled={isSubmitting}>
            Create
          </Button>
        </SheetActions>
      </form>
    </div>
  );
}

export default QuickDeckForm;
