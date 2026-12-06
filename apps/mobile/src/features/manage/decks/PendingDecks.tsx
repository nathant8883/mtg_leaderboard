/** Quick decks other players created for me: keep or reject (port of web's PendingDeckReview) */
import type { PendingDeckResponse } from '@podpal/api-client';
import { legacyColors as colors } from '@podpal/tokens';
import { Alert, Text, View } from 'react-native';

import { ColorPips } from '@/components/display/ColorPips';
import { CommanderArt } from '@/components/display/CommanderArt';
import { Section } from '@/components/display/Section';
import { apiErrorMessage } from '@/features/manage/apiError';
import { confirmDestructive } from '@/features/manage/confirm';
import { useAcceptDeck, useDeleteDeck } from '@/features/manage/decks/deckMutations';
import { manageStyles, PillButton } from '@/features/manage/parts';

export function PendingDecks({ decks }: { decks: PendingDeckResponse[] }) {
  const accept = useAcceptDeck();
  const reject = useDeleteDeck();
  const busy = accept.isPending || reject.isPending;

  if (decks.length === 0) return null;

  const onError = (title: string) => (error: unknown) => Alert.alert(title, apiErrorMessage(error, 'Try again.'));

  return (
    <Section title={`Pending Review (${decks.length})`}>
      {decks.map((deck) => (
        <View key={deck.id} style={manageStyles.row}>
          <CommanderArt uri={deck.commander_image_url} deckColors={deck.colors} width={56} height={56} />
          <View style={[manageStyles.grow, { gap: 2 }]}>
            <Text style={manageStyles.name} numberOfLines={1}>
              {deck.name}
            </Text>
            <Text style={manageStyles.sub} numberOfLines={1}>
              {deck.commander}
            </Text>
            <View style={manageStyles.row}>
              <ColorPips colors={deck.colors} size={14} />
              <Text style={[manageStyles.sub, { color: colors.primary, flexShrink: 1 }]} numberOfLines={1}>
                by {deck.created_by_player_name}
              </Text>
            </View>
          </View>
          <View style={manageStyles.actions}>
            <PillButton
              label="Keep"
              tone="success"
              disabled={busy}
              onPress={() => accept.mutate({ path: { deck_id: deck.id } }, { onError: onError("Couldn't keep deck") })}
            />
            <PillButton
              label="Reject"
              tone="danger"
              disabled={busy}
              onPress={() =>
                confirmDestructive(`Reject ${deck.name}?`, 'Reject', () =>
                  reject.mutate({ path: { deck_id: deck.id } }, { onError: onError("Couldn't reject deck") }),
                )
              }
            />
          </View>
        </View>
      ))}
    </Section>
  );
}
