import { initial, statsColoursPlayed, statsTierRows, type StatsTierDeck } from '@podpal/core';
import { leaderboardGetDeckLeaderboardOptions, podDynamicsGetColorStatsOptions, podDynamicsGetDeckStatsOptions } from '@podpal/api-client/query';
import { manaKey } from '@podpal/tokens';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { makeStyles, useTheme } from '@/theme';
import { Art, Gem, LoadFailed, LoadingBlock, ManaSymbol, Text } from '@/ui';

import { loadState, NoGames, StackedFigures, STATE_GAP, StatsTitle } from './parts';

const ART = 48;

/** One deck of a tier row: its commander's art, opening the deck's page. */
function TierDeck({ deck }: { deck: StatsTierDeck }) {
  const styles = useStyles();
  const face = (
    <Art
      src={deck.art}
      style={styles.art}
      fallback={
        <Text style={styles.mono} accessibilityElementsHidden importantForAccessibility="no">
          {initial(deck.commander || deck.name)}
        </Text>
      }
    />
  );
  const { deckId } = deck;
  if (!deckId) {
    return (
      <View accessible accessibilityRole="image" accessibilityLabel={deck.name}>
        {face}
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={deck.name}
      onPress={() => router.push({ pathname: '/deck/[deckId]', params: { deckId } })}
      style={({ pressed }) => pressed && styles.pressed}
    >
      {face}
    </Pressable>
  );
}

/** The pod's decks in tier rows, and the colours the pod played. */
export function DecksTab({ season }: { season: string }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const deckStats = useQuery(podDynamicsGetDeckStatsOptions({ query: { season } }));
  const colorStats = useQuery(podDynamicsGetColorStatsOptions({ query: { season } }));
  // Art and ids for the tier rows; without them the rows still stand, as initials
  const board = useQuery(leaderboardGetDeckLeaderboardOptions({ query: { season } }));

  const state = loadState([deckStats, colorStats]);
  if (state === 'loading' || (board.isPending && state === 'ready')) return <LoadingBlock />;
  if (state === 'failed' || !deckStats.data || !colorStats.data) {
    return (
      <LoadFailed style={STATE_GAP}
        onRetry={() => {
          void deckStats.refetch();
          void colorStats.refetch();
          void board.refetch();
        }}
      />
    );
  }

  const shares = statsColoursPlayed(colorStats.data);
  if (deckStats.data.commanders.length === 0 && shares.length === 0) return <NoGames />;

  const rows = statsTierRows(deckStats.data.commanders, board.data ?? []);

  return (
    <>
      <StatsTitle style={styles.first}>Deck tiers</StatsTitle>
      <View style={styles.tiers}>
        {rows.map((row) => (
          <View key={row.tier ?? 'unranked'} style={styles.tier}>
            {row.tier ? (
              <View style={styles.letter} accessible accessibilityLabel={`Tier ${row.tier}`}>
                {row.rarity ? <Gem rarity={row.rarity} /> : null}
                <Text style={styles.letterText}>{row.tier}</Text>
              </View>
            ) : (
              <View style={styles.letter} accessible accessibilityLabel="Unranked">
                <Text style={[styles.letterText, styles.letterNone]}>–</Text>
              </View>
            )}
            <View style={styles.decks}>
              {row.decks.map((deck) => (
                <TierDeck key={deck.name} deck={deck} />
              ))}
            </View>
          </View>
        ))}
      </View>

      {shares.length > 0 ? (
        <>
          <StatsTitle style={styles.next}>Colours played</StatsTitle>
          <View style={styles.mix} accessible accessibilityRole="image" accessibilityLabel={shares.map((share) => `${share.name} ${share.percent}%`).join(', ')}>
            {shares.map((share) => (
              <View key={share.color} style={[styles.mixPart, { flex: share.percent, backgroundColor: colors[manaKey[share.color]] }]} />
            ))}
          </View>
          <StackedFigures
            style={styles.figures}
            items={shares.slice(0, 4).map((share) => ({
              key: share.color,
              value: `${share.percent}%`,
              label: share.name,
              top: <ManaSymbol color={share.color} size={18} />,
            }))}
          />
        </>
      ) : null}
    </>
  );
}

const useStyles = makeStyles(({ colors, radius, space, type }) => ({
  first: { marginTop: space[5] },
  next: { marginTop: 26 },
  tiers: { gap: 10 },
  tier: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  letter: { width: 40, alignItems: 'center', gap: space[1] },
  letterText: { fontFamily: type.displayM.fontFamily, fontSize: 20, lineHeight: 22, color: colors.textPrimary },
  letterNone: { color: colors.textTertiary },
  decks: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 6, minHeight: 64, padding: space[2], borderRadius: radius.sm, backgroundColor: colors.bgSurface },
  art: { width: ART, height: ART, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  // A deck with no art: its commander's initial on the plain block
  mono: { fontFamily: type.displayM.fontFamily, fontSize: 20, lineHeight: 24, color: colors.textSecondary },
  pressed: { opacity: 0.7 },
  mix: { flexDirection: 'row', height: 10, gap: 2, borderRadius: 3, overflow: 'hidden' },
  mixPart: { minWidth: 2, height: '100%' },
  figures: { marginTop: 14 },
}));
