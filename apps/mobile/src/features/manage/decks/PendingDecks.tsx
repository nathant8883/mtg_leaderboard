/** Decks other players made for you during a game, to keep or delete */
import type { PendingDeckResponse } from '@podpal/api-client';
import { shortDate } from '@podpal/core';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { apiErrorMessage } from '@/features/manage/apiError';
import { confirmDestructive } from '@/features/manage/confirm';
import { useAcceptDeck, useDeleteDeck } from '@/features/manage/decks/deckMutations';
import { makeStyles } from '@/theme';
import { ArtThumb, Button, Group, Row, Section, showToast } from '@/ui';

export function PendingDecks({ decks, style }: { decks: PendingDeckResponse[]; style?: StyleProp<ViewStyle> }) {
  const styles = useStyles();
  const accept = useAcceptDeck();
  const reject = useDeleteDeck();
  const busy = accept.isPending || reject.isPending;

  if (decks.length === 0) return null;

  return (
    <Section title="Pending decks" style={style}>
      <Group>
        {decks.map((deck) => (
          <Row
            key={deck.id}
            card
            leading={<ArtThumb src={deck.commander_image_url} />}
            title={deck.name}
            sub={[deck.created_by_player_name, shortDate(deck.created_at)].filter(Boolean).join(' · ')}
            trailing={
              <View style={styles.actions}>
                <Button
                  variant="secondary"
                  size="s"
                  disabled={busy}
                  accessibilityLabel={`Keep ${deck.name}`}
                  onPress={() =>
                    accept.mutate(
                      { path: { deck_id: deck.id } },
                      { onError: (error) => showToast(apiErrorMessage(error, 'Could not keep the deck')) },
                    )
                  }
                >
                  Keep
                </Button>
                <Button
                  variant="danger"
                  size="s"
                  disabled={busy}
                  accessibilityLabel={`Delete ${deck.name}`}
                  onPress={() =>
                    confirmDestructive(`Delete ${deck.name}?`, 'Delete', () =>
                      reject.mutate(
                        { path: { deck_id: deck.id } },
                        { onError: (error) => showToast(apiErrorMessage(error, 'Could not delete the deck')) },
                      ),
                    )
                  }
                >
                  Delete
                </Button>
              </View>
            }
          />
        ))}
      </Group>
    </Section>
  );
}

const useStyles = makeStyles(({ space }) => ({
  actions: { flexDirection: 'row', gap: space[2] },
}));
