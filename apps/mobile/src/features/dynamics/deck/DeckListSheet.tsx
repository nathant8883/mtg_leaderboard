import type { Decklist, DecklistVisibility } from '@podpal/core';
import { useState } from 'react';
import { View } from 'react-native';

import { makeStyles } from '@/theme';
import { Button, Field, Group, Row, Segmented, Sheet, Text, TextField } from '@/ui';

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
  const styles = useStyles();
  const [face, setFace] = useState<ListSheetFace>(start);
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');

  // Each opening starts where it was asked to
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setFace(start);
      setUrl('');
      setError('');
    }
  }

  // While a change is under way the controls stay as they are and ignore presses
  const whenIdle = (action: () => void) => {
    if (!busy) action();
  };

  const submit = async () => {
    const address = url.trim();
    if (!address || busy) return;
    setError('');
    const failed = await onLink(address);
    if (failed) setError(failed);
  };

  // Without a list there is only the link field
  const shown: ListSheetFace = decklist ? face : 'link';
  const title = shown === 'unlink' ? 'Unlink this list?' : shown === 'link' ? (decklist ? 'Change link' : 'Link a list') : 'List';

  const said = problem ? (
    <Text variant="caption" color="signalLoss" accessibilityRole="alert" accessibilityLiveRegion="polite">
      {problem}
    </Text>
  ) : null;

  return (
    <Sheet open={open} onClose={onClose} title={title} contentStyle={styles.content}>
      {shown === 'controls' && decklist ? (
        <>
          <Field label="Who can see it">
            <Segmented options={VISIBILITY} value={decklist.visibility} onChange={(visibility) => whenIdle(() => onVisibility(visibility))} label="Who can see it" />
          </Field>
          <Group plain>
            <Row
              flush
              plain
              title="Refresh"
              value={busy === 'refresh' ? 'Refreshing…' : `Checked ${formatListDate(decklist.last_checked_at)}`}
              onPress={() => whenIdle(onRefresh)}
            />
            <Row flush plain title="Change link" chevron onPress={() => whenIdle(() => setFace('link'))} />
            <Row flush accessibilityLabel="Unlink" onPress={() => whenIdle(() => setFace('unlink'))}>
              <Text variant="label" color="actionDangerFg" style={styles.danger}>
                Unlink
              </Text>
            </Row>
          </Group>
          {said}
        </>
      ) : null}

      {shown === 'link' ? (
        <>
          <TextField
            label="Moxfield, ManaBox or Archidekt link"
            icon="link"
            keyboardType="url"
            autoCapitalize="none"
            autoCorrect={false}
            spellCheck={false}
            autoComplete="off"
            placeholder="moxfield.com/decks/…"
            value={url}
            onChangeText={setUrl}
            error={error || null}
            editable={!busy}
            returnKeyType="go"
            onSubmitEditing={() => void submit()}
          />
          <Button block disabled={!url.trim()} loading={busy === 'link'} onPress={() => void submit()}>
            Link
          </Button>
        </>
      ) : null}

      {shown === 'unlink' ? (
        <View style={styles.unlink}>
          <Text variant="bodyS" color="textSecondary">
            Its history goes too.
          </Text>
          <Button variant="danger" block loading={busy === 'unlink'} onPress={() => whenIdle(onUnlink)}>
            Unlink
          </Button>
          <Button variant="ghost" block onPress={() => whenIdle(() => setFace('controls'))}>
            Cancel
          </Button>
          {said}
        </View>
      ) : null}
    </Sheet>
  );
}

const useStyles = makeStyles(({ space, type }) => ({
  content: { gap: space[4] },
  danger: { fontSize: type.title.fontSize, lineHeight: type.title.lineHeight },
  unlink: { gap: space[3] },
}));
