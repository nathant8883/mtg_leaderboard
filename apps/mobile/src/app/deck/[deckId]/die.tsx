import { decksSetDeckDiceMutation } from '@podpal/api-client/query';
import type { DeckResponse } from '@podpal/api-client';
import { dieOf, type DieId } from '@podpal/core';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Redirect, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { DiePreview, DieRails, DieState, DieWell, SeatCard } from '@/features/dice/DicePicker';
import { deckPageKeys, fetchDeck } from '@/features/dynamics/deck/requests';
import { DECK_ENDPOINTS, invalidateEndpoints } from '@/features/manage/queries';
import { useAuth } from '@/lib/auth/AuthProvider';
import { makeStyles } from '@/theme';
import { Group, LoadFailed, Loading, Row, Screen, showToast, Text } from '@/ui';

/**
 * A deck's die, for its owner: the deck's own die, picked from Customize's rails, or the player's
 * die. A deck's own die is a Pod Pal Plus pick; one already set stays On without Plus.
 */
export default function DeckDieScreen() {
  const styles = useStyles();
  const { deckId = '' } = useLocalSearchParams<{ deckId: string }>();
  const { player } = useAuth();
  const queryClient = useQueryClient();
  const deck = useQuery({ queryKey: deckPageKeys.deck(deckId), queryFn: () => fetchDeck(deckId) });
  const [open, setOpen] = useState<DieId | null>(null);

  const save = useMutation({
    ...decksSetDeckDiceMutation(),
    onSuccess: (next: DeckResponse) => {
      queryClient.setQueryData(deckPageKeys.deck(deckId), next);
      // Seat assignment and every deck list read the deck's die
      void invalidateEndpoints(queryClient, DECK_ENDPOINTS);
      setOpen(null);
    },
    onError: () => showToast("Couldn't save"),
  });

  if (!player) return <Redirect href="/me/settings" />;
  const found = deck.data;
  if (found && found.player_id !== player.id) return <Redirect href={{ pathname: '/deck/[deckId]', params: { deckId } }} />;

  const hasPlus = player.has_plus === true;
  const own = found?.dice ? dieOf(found.dice) : null;
  const mine = dieOf(player.dice);
  const locked = (die: DieId) => !hasPlus && die !== own;
  const pick = (dice: DieId | null) => save.mutate({ path: { deck_id: deckId }, body: { dice } });

  return (
    <Screen contentStyle={styles.content}>
      <Stack.Screen options={{ title: '' }} />
      <Text variant="displayL" accessibilityRole="header">
        Die
      </Text>
      {!found ? (
        deck.isError || deck.data === null ? (
          <LoadFailed onRetry={() => void deck.refetch()} />
        ) : (
          <Loading />
        )
      ) : (
        <>
          <SeatCard name={player.name} sub={found.name} die={own ?? mine} />
          <Group style={styles.yours}>
            <Row
              leading={<DieWell die={mine} />}
              title="Your die"
              plain
              minHeight={64}
              trailing={<DieState on={own == null} locked={false} />}
              onPress={own != null && !save.isPending ? () => pick(null) : undefined}
            />
          </Group>
          <DieRails current={own} locked={locked} onOpen={setOpen} />
          <DiePreview
            die={open}
            current={own}
            locked={open != null && locked(open)}
            saving={save.isPending}
            onClose={() => setOpen(null)}
            onUse={pick}
          />
        </>
      )}
    </Screen>
  );
}

const useStyles = makeStyles(({ space }) => ({
  content: { paddingBottom: space[8] },
  yours: { marginBottom: space[2] },
}));
