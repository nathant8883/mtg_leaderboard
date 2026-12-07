/**
 * Placeholder for the deck page (stats team): the deck's name, commander and colours, and
 * for its owner the way to the edit form, which is what `/decks/<id>` opened before.
 * The page with List, Stats, Bracket and History replaces this file's contents.
 */
import { decksGetDeckOptions } from '@podpal/api-client/query';
import { useQuery } from '@tanstack/react-query';
import { Stack, useLocalSearchParams } from 'expo-router';

import { useAuth } from '@/lib/auth/AuthProvider';
import { makeStyles, useTheme } from '@/theme';
import { ArtThumb, Button, EmptyState, Group, IconButton, ManaPips, Row, Screen } from '@/ui';

export default function DeckScreen() {
  const styles = useStyles();
  const { deckId } = useLocalSearchParams<{ deckId: string }>();
  const { player } = useAuth();
  const { size } = useTheme();
  const deck = useQuery(decksGetDeckOptions({ path: { deck_id: deckId } }));
  const mine = !!deck.data && deck.data.player_id === player?.id;

  return (
    <Screen refreshing={deck.isRefetching} onRefresh={() => void deck.refetch()} contentStyle={styles.content}>
      <Stack.Screen
        options={{
          title: deck.data?.name ?? '',
          headerRight: mine ? () => <IconButton icon="edit" label="Edit" href={{ pathname: '/deck/[deckId]/edit', params: { deckId } }} /> : undefined,
        }}
      />
      {deck.data ? (
        <Group>
          <Row
            leading={<ArtThumb src={deck.data.commander_image_url} width={size.avatarL} height={size.avatarL} />}
            title={deck.data.name}
            sub={deck.data.commander}
            trailing={<ManaPips colors={deck.data.colors} />}
          />
        </Group>
      ) : deck.isError ? (
        <EmptyState icon="deck" title="Couldn't load">
          <Button size="s" onPress={() => void deck.refetch()}>
            Retry
          </Button>
        </EmptyState>
      ) : null}
    </Screen>
  );
}

const useStyles = makeStyles(({ space }) => ({
  content: { paddingTop: space[4] },
}));
