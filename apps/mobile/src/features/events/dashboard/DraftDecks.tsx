/**
 * Draft deck registration: each player names their drafted deck and its
 * colors (web does this inline on the seat grid; here it's on the dashboard,
 * before anyone sits down). Players edit their own; the organizer edits any.
 */
import type { EventResponse } from '@podpal/api-client';
import { MANA_COLORS, WUBRG_ORDER, type ManaColor } from '@podpal/core';
import { legacyColors as colors, legacyFontSizes as fontSizes, legacySpacing as spacing } from '@podpal/tokens';
import { Pencil } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ColorPips } from '@/components/display/ColorPips';
import { PlayerAvatar } from '@/components/display/PlayerAvatar';
import { Sheet } from '@/components/display/Sheet';
import { TextField } from '@/components/display/TextField';
import { Button } from '@/components/ui';
import { alpha, eventStyles } from '@/features/events/parts';
import { useEventMutations } from '@/features/events/queries';
import { apiErrorMessage } from '@/features/manage/apiError';
import { ErrorText } from '@/features/manage/parts';

export function DraftDecks({ event, canEdit }: { event: EventResponse; canEdit: (playerId: string) => boolean }) {
  const [editing, setEditing] = useState<string | null>(null);
  const deckOf = (id: string) => event.draft_decks.find((d) => d.player_id === id);

  return (
    <View>
      {event.players.map((p) => {
        const deck = deckOf(p.player_id);
        const editable = canEdit(p.player_id);
        return (
          <Pressable
            key={p.player_id}
            disabled={!editable}
            onPress={() => setEditing(p.player_id)}
            accessibilityRole={editable ? 'button' : undefined}
            style={({ pressed }) => [eventStyles.row, styles.row, pressed && styles.pressed]}
          >
            <PlayerAvatar name={p.player_name} customAvatar={p.avatar} size={28} />
            <View style={eventStyles.grow}>
              <Text style={styles.player} numberOfLines={1}>
                {p.player_name}
              </Text>
              <Text style={[styles.deck, !deck && styles.none]} numberOfLines={1}>
                {deck?.name ?? '—'}
              </Text>
            </View>
            {deck && <ColorPips colors={deck.colors} size={16} />}
            {editable && <Pencil color={colors.textMuted} size={16} />}
          </Pressable>
        );
      })}
      {editing && (
        <DraftDeckSheet
          key={editing}
          event={event}
          playerId={editing}
          onClose={() => setEditing(null)}
        />
      )}
    </View>
  );
}

function DraftDeckSheet({ event, playerId, onClose }: { event: EventResponse; playerId: string; onClose: () => void }) {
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
    <Sheet visible onClose={onClose} title={playerName}>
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
              style={[styles.color, on && { borderColor: colors.primary, backgroundColor: alpha(colors.primary, 0.15) }]}
            >
              <View style={!on && styles.off}>
                <ColorPips colors={[color]} size={28} />
              </View>
            </Pressable>
          );
        })}
      </View>
      <ErrorText>{error}</ErrorText>
      <Button label="Save" onPress={save} loading={registerDraftDeck.isPending} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 48, paddingVertical: spacing.xs },
  pressed: { opacity: 0.7 },
  player: { color: colors.text, fontSize: fontSizes.sm, fontWeight: '600' },
  deck: { color: colors.textMuted, fontSize: fontSizes.xs },
  none: { color: colors.textFaint },
  colors: { flexDirection: 'row', justifyContent: 'space-between' },
  color: {
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 2,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  off: { opacity: 0.35 },
});
