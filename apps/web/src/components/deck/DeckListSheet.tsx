import type { Decklist, DecklistVisibility } from '@podpal/core';
import { useEffect, useState, type FormEvent } from 'react';

import { Button, Field, Row, Segmented, Sheet, TextField } from '../../ui';
import { formatListDate } from './DeckCards';

export type ListSheetFace = 'controls' | 'link' | 'unlink';

interface DeckListSheetProps {
  open: boolean;
  onClose: () => void;
  /** What the sheet opens on: the controls of a linked list, or the link field. */
  start: ListSheetFace;
  decklist: Decklist | null;
  /** What is under way: 'link', 'refresh', 'visibility' or 'unlink'. */
  busy: string | null;
  /** Each returns null when it worked, or what to tell the player. */
  onLink: (url: string) => Promise<string | null>;
  onRefresh: () => void;
  onVisibility: (visibility: DecklistVisibility) => void;
  onUnlink: () => void;
}

const VISIBILITY: { value: DecklistVisibility; label: string }[] = [
  { value: 'shown', label: 'Shown' },
  { value: 'hidden', label: 'Hidden' },
];

/** The owner's side of a deck's list: who sees it, refresh it, point it somewhere else, unlink it. */
export function DeckListSheet({ open, onClose, start, decklist, busy, onLink, onRefresh, onVisibility, onUnlink }: DeckListSheetProps) {
  const [face, setFace] = useState<ListSheetFace>(start);
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');

  // Each opening starts where it was asked to
  useEffect(() => {
    if (!open) return;
    setFace(start);
    setUrl('');
    setError('');
  }, [open, start]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const address = url.trim();
    if (!address || busy) return;
    setError('');
    const problem = await onLink(address);
    if (problem) setError(problem);
  };

  // Without a list there is only the link field
  const shown: ListSheetFace = decklist ? face : 'link';
  const title = shown === 'unlink' ? 'Unlink this list?' : shown === 'link' ? (decklist ? 'Change link' : 'Link a list') : 'List';

  return (
    <Sheet open={open} onClose={onClose} title={title}>
      {shown === 'controls' && decklist ? (
        <>
          <Field label="Who can see it">
            <Segmented
              options={VISIBILITY.map((option) => ({ ...option, disabled: Boolean(busy) }))}
              value={decklist.visibility}
              onChange={onVisibility}
              label="Who can see it"
            />
          </Field>
          <div className="mt-3">
            <Row
              className="pl-0"
              plain
              title="Refresh"
              value={busy === 'refresh' ? 'Refreshing…' : `Checked ${formatListDate(decklist.last_checked_at)}`}
              disabled={Boolean(busy)}
              onClick={onRefresh}
            />
            <Row className="pl-0" plain title="Change link" chevron disabled={Boolean(busy)} onClick={() => setFace('link')} />
            <Row
              className="pl-0"
              plain
              title={<span className="text-action-danger-fg">Unlink</span>}
              disabled={Boolean(busy)}
              onClick={() => setFace('unlink')}
            />
          </div>
        </>
      ) : null}

      {shown === 'link' ? (
        <form onSubmit={submit} className="grid gap-4">
          <TextField
            label="Moxfield or ManaBox link"
            icon="link"
            type="url"
            inputMode="url"
            autoComplete="off"
            placeholder="moxfield.com/decks/…"
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            error={error || undefined}
            disabled={Boolean(busy)}
            data-autofocus
          />
          <Button type="submit" block disabled={Boolean(busy) || !url.trim()}>
            {busy === 'link' ? 'Linking…' : 'Link'}
          </Button>
        </form>
      ) : null}

      {shown === 'unlink' ? (
        <div className="grid gap-3">
          <p className="type-body-s text-text-secondary">Its history goes too.</p>
          <Button variant="danger" block disabled={Boolean(busy)} onClick={onUnlink}>
            {busy === 'unlink' ? 'Unlinking…' : 'Unlink'}
          </Button>
          <Button variant="ghost" block disabled={Boolean(busy)} onClick={() => setFace('controls')}>
            Cancel
          </Button>
        </div>
      ) : null}
    </Sheet>
  );
}
