/**
 * Draft deck registration: each player names their drafted deck and its
 * colors (web does this inline on the seat grid; here it's on the event's page,
 * before anyone sits down). Players edit their own; the organizer edits any.
 */
import type { EventResponse } from '@podpal/api-client';
import { eventPlayerPhoto, MANA_COLORS, WUBRG_ORDER, type ManaColor } from '@podpal/core';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { useEventMutations } from '@/features/events/queries';
import { apiErrorMessage } from '@/features/manage/apiError';
import { makeStyles, useTheme } from '@/theme';
import { Avatar, Button, Group, Icon, ManaPips, ManaSymbol, Row, Sheet, Text, TextField } from '@/ui';

export function DraftDecks({ event, myId, canEdit }: { event: EventResponse; myId?: string | null; canEdit: (playerId: string) => boolean }) {
  const { colors, size } = useTheme();
  const [editing, setEditing] = useState<string | null>(null);
  const deckOf = (id: string) => event.draft_decks.find((d) => d.player_id === id);

  return (
    <>
      <Group>
        {event.players.map((p) => {
          const deck = deckOf(p.player_id);
          const editable = canEdit(p.player_id);
          return (
            <Row
              key={p.player_id}
              onPress={editable ? () => setEditing(p.player_id) : undefined}
              accessibilityLabel={editable ? `${p.player_name}, ${deck?.name ?? 'no deck'}, edit` : undefined}
              leading={<Avatar name={p.player_name} src={eventPlayerPhoto(p.avatar)} me={p.player_id === myId} decorative />}
              title={p.player_name}
              sub={deck?.name}
              trailing={
                <>
                  {deck && deck.colors.length > 0 ? <ManaPips colors={deck.colors} size={16} /> : null}
                  {editable ? <Icon name="edit" size={size.iconS} color={colors.textTertiary} /> : null}
                </>
              }
            />
          );
        })}
      </Group>
      {editing ? <DraftDeckSheet key={editing} event={event} playerId={editing} onClose={() => setEditing(null)} /> : null}
    </>
  );
}

function DraftDeckSheet({ event, playerId, onClose }: { event: EventResponse; playerId: string; onClose: () => void }) {
  const styles = useStyles();
  const existing = event.draft_decks.find((d) => d.player_id === playerId);
  const playerName = event.players.find((p) => p.player_id === playerId)?.player_name ?? '';
  const { registerDraftDeck } = useEventMutations();
  const [name, setName] = useState(existing?.name ?? '');
  const [picked, setPicked] = useState<string[]>(existing?.colors ?? []);
  const [error, setError] = useState<string | null>(null);

  const toggle = (color: ManaColor) =>
    setPicked((prev) => (prev.includes(color) ? prev.filter((c) => c !== color) : [...prev, color]));

  const save = () =>
    registerDraftDeck.mutate(
      { path: { event_id: event.id }, body: { player_id: playerId, name: name.trim() || 'Draft Deck', colors: picked } },
      { onSuccess: onClose, onError: (e) => setError(apiErrorMessage(e, "Couldn't save deck")) },
    );

  return (
    <Sheet open onClose={onClose} title={playerName} contentStyle={styles.sheet}>
      <TextField
        label="Deck"
        value={name}
        onChangeText={setName}
        placeholder="Draft Deck"
        maxLength={60}
        autoFocus={!existing}
        editable={!registerDraftDeck.isPending}
      />
      <View style={styles.colors}>
        {(WUBRG_ORDER as ManaColor[]).map((color) => {
          const on = picked.includes(color);
          return (
            <Pressable
              key={color}
              onPress={() => toggle(color)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              accessibilityLabel={MANA_COLORS[color].name}
              style={[styles.color, on && styles.colorOn]}
            >
              <View style={!on && styles.off}>
                <ManaSymbol color={color} size={28} />
              </View>
            </Pressable>
          );
        })}
      </View>
      {error ? (
        <Text variant="bodyS" color="signalLoss" accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
      <Button block onPress={save} loading={registerDraftDeck.isPending}>
        Save
      </Button>
    </Sheet>
  );
}

const useStyles = makeStyles(({ colors, radius, space }) => ({
  sheet: { gap: space[4], paddingTop: space[2] },
  colors: { flexDirection: 'row', justifyContent: 'space-between' },
  color: {
    width: 52,
    height: 52,
    borderRadius: radius.full,
    borderWidth: 2,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  colorOn: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  off: { opacity: 0.35 },
}));
