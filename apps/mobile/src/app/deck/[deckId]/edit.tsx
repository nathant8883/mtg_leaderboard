import { decksGetDeckMatchCountsOptions, decksGetDeckOptions } from '@podpal/api-client/query';
import { useQuery } from '@tanstack/react-query';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { DeckSheet } from '@/features/manage/decks/DeckForm';
import { ListLoading, LoadFailed } from '@/features/stats/LoadFailed';
import { makeStyles } from '@/theme';
import { ArtHero, ManaPips, Screen, Text } from '@/ui';

/** A deck's edit sheet at its own address, over the deck's art: where the deck page's Edit button leads. */
export default function EditDeckScreen() {
  const styles = useStyles();
  const { deckId } = useLocalSearchParams<{ deckId: string }>();
  const deck = useQuery({ ...decksGetDeckOptions({ path: { deck_id: deckId } }), staleTime: 0 });
  const everPlayed = useQuery(decksGetDeckMatchCountsOptions());
  const [open, setOpen] = useState(true);

  const back = () => (router.canGoBack() ? router.back() : router.replace('/me'));
  const close = () => {
    setOpen(false);
    back();
  };
  // The deck's own page is under this one, and the deck is gone: both are left
  const deleted = () => {
    setOpen(false);
    router.dismissTo('/me');
  };

  return (
    <Screen edges={['left', 'right']}>
      <Stack.Screen options={{ headerShown: false }} />
      {deck.data ? (
        <ArtHero
          art={deck.data.commander_image_url}
          height={300}
          onBack={back}
          title={deck.data.name}
          sub={
            <>
              {deck.data.colors.length > 0 && <ManaPips colors={deck.data.colors} />}
              <Text variant="bodyS" color="textSecondary" numberOfLines={1}>
                {deck.data.commander}
              </Text>
            </>
          }
        />
      ) : deck.isPending ? (
        <ListLoading style={styles.state} />
      ) : (
        <LoadFailed onRetry={() => void deck.refetch()} style={styles.state} />
      )}
      {deck.data && (
        <DeckSheet
          open={open}
          deck={deck.data}
          gamesPlayed={everPlayed.data ? (everPlayed.data[deck.data.id] ?? 0) : undefined}
          onClose={close}
          onDeleted={deleted}
        />
      )}
    </Screen>
  );
}

const useStyles = makeStyles(({ space }) => ({
  state: { marginTop: space[12] * 2 },
}));
