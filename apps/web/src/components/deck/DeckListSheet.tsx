import type { Decklist, DecklistVisibility } from '@podpal/core';
import { useEffect, useRef, useState, type FormEvent } from 'react';

import { Button, Field, Row, Segmented, Sheet, TextField } from '../../ui';
import { formatListDate } from './dates';

export type ListSheetFace = 'controls' | 'link' | 'unlink';

interface DeckListSheetProps {
  open: boolean;
  onClose: () => void;
  /** What the sheet opens on: the controls of a linked list, or the link field. */
  start: ListSheetFace;
  decklist: Decklist | null;
  /** What is under way: 'link', 'refresh', 'visibility' or 'unlink'. */
  busy: string | null;
  /** Why the last refresh, hide, show or unlink did not go through. */
  problem?: string | null;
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
export function DeckListSheet({ open, onClose, start, decklist, busy, problem, onLink, onRefresh, onVisibility, onUnlink }: DeckListSheetProps) {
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

  // While a change is under way the controls stay as they are and ignore presses: disabling the
  // one just pressed would drop the keyboard's focus out of the sheet
  const whenIdle = (action: () => void) => {
    if (!busy) action();
  };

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

  // Moving between faces takes away the control that was pressed: focus goes to the new face's
  // field, or to the sheet, so the keyboard stays inside. The sheet places focus itself on opening.
  const content = useRef<HTMLDivElement>(null);
  const opening = useRef(true);
  useEffect(() => {
    if (!open) {
      opening.current = true;
      return;
    }
    if (opening.current) {
      opening.current = false;
      return;
    }
    const node = content.current;
    const target = node?.querySelector<HTMLElement>('[data-autofocus]') ?? node?.closest<HTMLElement>('[role="dialog"]');
    target?.focus({ preventScroll: true });
  }, [open, shown]);
  const title = shown === 'unlink' ? 'Unlink this list?' : shown === 'link' ? (decklist ? 'Change link' : 'Link a list') : 'List';

  const said = problem ? (
    <p className="mt-2 type-caption text-signal-loss" role="alert">
      {problem}
    </p>
  ) : null;

  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <div ref={content}>
        {shown === 'controls' && decklist ? (
          <>
            <Field label="Who can see it">
              <Segmented options={VISIBILITY} value={decklist.visibility} onChange={(visibility) => whenIdle(() => onVisibility(visibility))} label="Who can see it" />
            </Field>
            <div className="mt-3">
              <Row
                className="pl-0"
                plain
                title="Refresh"
                value={busy === 'refresh' ? 'Refreshing…' : `Checked ${formatListDate(decklist.last_checked_at)}`}
                onClick={() => whenIdle(onRefresh)}
              />
              <Row className="pl-0" plain title="Change link" chevron onClick={() => whenIdle(() => setFace('link'))} />
              <Row className="pl-0" plain title={<span className="text-action-danger-fg">Unlink</span>} onClick={() => whenIdle(() => setFace('unlink'))} />
            </div>
            {said}
          </>
        ) : null}

        {shown === 'link' ? (
          <form onSubmit={submit} className="grid gap-4">
            <TextField
              label="Moxfield, ManaBox or Archidekt link"
              icon="link"
              // Not type="url": the server reads an address with or without its https://
              inputMode="url"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              autoComplete="off"
              placeholder="moxfield.com/decks/…"
              value={url}
              onChange={(event) => setUrl(event.target.value)}
              error={error || undefined}
              readOnly={Boolean(busy)}
              data-autofocus
            />
            <Button type="submit" block disabled={!url.trim()}>
              {busy === 'link' ? 'Linking…' : 'Link'}
            </Button>
          </form>
        ) : null}

        {shown === 'unlink' ? (
          <div className="grid gap-3">
            <p className="type-body-s text-text-secondary">Its history goes too.</p>
            <Button variant="danger" block onClick={() => whenIdle(onUnlink)}>
              {busy === 'unlink' ? 'Unlinking…' : 'Unlink'}
            </Button>
            <Button variant="ghost" block onClick={() => whenIdle(() => setFace('controls'))}>
              Cancel
            </Button>
            {said}
          </div>
        ) : null}
      </div>
    </Sheet>
  );
}
