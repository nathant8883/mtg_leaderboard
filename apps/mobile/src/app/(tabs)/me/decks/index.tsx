import type { PlayerDeckStats } from '@podpal/api-client';
import { decksGetPendingDecksOptions, playersGetPlayerDetailOptions } from '@podpal/api-client/query';
import { legacyColors as colors } from '@podpal/tokens';
import { useQuery } from '@tanstack/react-query';
import { router, Stack } from 'expo-router';
import { Plus } from 'lucide-react-native';
import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ColorPips } from '@/components/display/ColorPips';
import { CommanderArt } from '@/components/display/CommanderArt';
import { ErrorState, Section } from '@/components/display/Section';
import { Button, EmptyState, Loading } from '@/components/ui';
import { sortOwnedDecks } from '@/features/manage/decks/deckLogic';
import { PendingDecks } from '@/features/manage/decks/PendingDecks';
import { Chip, FormScroll, HeaderIconButton, manageStyles } from '@/features/manage/parts';
import { usePullToRefresh } from '@/features/stats/usePullToRefresh';
import { useAuth } from '@/lib/auth/AuthProvider';

const newDeck = () => router.push('/me/decks/new');

export default function MyDecksScreen() {
  const { player } = useAuth();
  // Player detail lists every deck the player owns, disabled ones included
  const detail = useQuery({
    ...playersGetPlayerDetailOptions({ path: { player_id: player?.id ?? '' }, query: { season: 'all' } }),
    enabled: !!player,
  });
  const pending = useQuery(decksGetPendingDecksOptions());
  const { refreshing, onRefresh } = usePullToRefresh([detail, pending]);

  const decks = useMemo(
    () => sortOwnedDecks(detail.data?.decks ?? [], new Set((pending.data ?? []).map((d) => d.id))),
    [detail.data, pending.data],
  );

  return (
    <>
      <Stack.Screen
        options={{ title: 'My Decks', headerRight: () => <HeaderIconButton icon={Plus} label="New Deck" onPress={newDeck} /> }}
      />
      {detail.isPending ? (
        <Loading />
      ) : detail.isError ? (
        <ErrorState onRetry={() => void detail.refetch()} />
      ) : (
        <FormScroll refreshing={refreshing} onRefresh={onRefresh}>
          <PendingDecks decks={pending.data ?? []} />
          {decks.length === 0 ? (
            <>
              <EmptyState title="No decks yet" />
              <Button label="New Deck" onPress={newDeck} />
            </>
          ) : (
            <Section title="Decks">
              {decks.map((deck) => (
                <DeckRow key={deck.deck_id} deck={deck} />
              ))}
            </Section>
          )}
        </FormScroll>
      )}
    </>
  );
}

function DeckRow({ deck }: { deck: PlayerDeckStats }) {
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/deck/[deckId]/edit', params: { deckId: deck.deck_id } })}
      accessibilityRole="button"
      accessibilityLabel={deck.deck_name}
      style={({ pressed }) => [manageStyles.row, deck.disabled && styles.disabled, pressed && styles.pressed]}
    >
      <CommanderArt uri={deck.commander_image_url} deckColors={deck.colors} width={56} height={56} />
      <View style={[manageStyles.grow, styles.info]}>
        <Text style={manageStyles.name} numberOfLines={1}>
          {deck.deck_name}
        </Text>
        <Text style={manageStyles.sub} numberOfLines={1}>
          {deck.commander}
        </Text>
        <View style={manageStyles.row}>
          <ColorPips colors={deck.colors} size={14} />
          <Text style={manageStyles.sub}>
            {deck.wins}-{deck.losses}
          </Text>
          {deck.disabled && <Chip label="Disabled" color={colors.textMuted} />}
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  info: { gap: 2 },
  disabled: { opacity: 0.55 },
  pressed: { opacity: 0.7 },
});
