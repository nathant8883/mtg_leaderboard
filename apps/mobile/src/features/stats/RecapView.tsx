/**
 * A season's recap, over the whole screen: your top deck's art, where you placed, the season,
 * your figures, that deck, and Share. Its own page and the prompt after a season ends both draw
 * it. It stays dark in both themes, as everything on art does, so its pieces are drawn here in
 * the night colours rather than with the themed kit.
 */
import type { SeasonRecapResponse } from '@podpal/api-client';
import { seasonsGetPendingRecapOptions, seasonsMarkRecapSeenMutation } from '@podpal/api-client/query';
import { ordinal, rarityForPlace, recapShareText } from '@podpal/core';
import { nightColors, radius, space, type } from '@podpal/tokens';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import { StatusBar } from 'expo-status-bar';
import { Modal, Pressable, ScrollView, Share, StyleSheet, Text as NativeText, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuth } from '@/lib/auth/AuthProvider';
import { Art, ArtThumb, Gem, Icon, IconButton, ManaPips, showToast } from '@/ui';

const ink = nightColors;

/** A night colour at an opacity */
function veil(hex: string, opacity: number): string {
  const value = parseInt(hex.replace('#', ''), 16);
  return `rgba(${(value >> 16) & 255}, ${(value >> 8) & 255}, ${value & 255}, ${opacity})`;
}

/** The scrim over the recap's art, fading into the canvas under it */
const SCRIM = `linear-gradient(180deg, ${veil(ink.bgCanvas, 0.3)} 0%, ${veil(ink.bgCanvas, 0)} 25%, ${veil(ink.bgCanvas, 0.5)} 70%, ${ink.bgCanvas} 100%)`;

async function share(recap: SeasonRecapResponse) {
  const text = recapShareText(recap);
  try {
    await Share.share({ message: text, title: recap.season.label });
    return;
  } catch {
    // No share sheet here: the line is copied instead
  }
  try {
    await Clipboard.setStringAsync(text);
    showToast('Copied');
  } catch {
    showToast('Could not share');
  }
}

export function RecapView({ recap, onClose }: { recap: SeasonRecapResponse; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const played = recap.games_played > 0;
  const deck = recap.top_deck;
  const figures = [
    ...(recap.elo != null ? [{ key: 'elo', value: Math.round(recap.elo), word: 'Elo' }] : []),
    { key: 'wins', value: recap.wins, word: recap.wins === 1 ? 'win' : 'wins' },
    { key: 'games', value: recap.games_played, word: recap.games_played === 1 ? 'game' : 'games' },
  ];

  return (
    <View style={styles.root} accessibilityViewIsModal accessibilityLabel={`${recap.season.label} recap`} testID="recap">
      <StatusBar style="light" />
      <Art src={deck?.commander_image_url} scrim={SCRIM} style={styles.art} />

      {/* On a screen too short for it, the words scroll over the art */}
      <ScrollView
        style={styles.fill}
        contentContainerStyle={[
          styles.body,
          { paddingTop: insets.top + space[12] + space[5], paddingBottom: Math.max(space[6], insets.bottom + 10) },
        ]}
        showsVerticalScrollIndicator={false}
        bounces={false}
      >
        {recap.rank != null ? (
          <View style={styles.place} accessible accessibilityLabel={`${ordinal(recap.rank)} place`}>
            <NativeText style={styles.placeNumeral}>{recap.rank}</NativeText>
            <Gem rarity={rarityForPlace(recap.rank)} size={16} style={styles.gem} />
          </View>
        ) : (
          <NativeText style={styles.unranked}>Unranked</NativeText>
        )}
        <NativeText style={styles.season} accessibilityRole="header">
          {recap.season.label}
        </NativeText>

        {played && (
          <View style={styles.bar} accessible accessibilityRole="image" accessibilityLabel={`${recap.wins} wins, ${recap.losses} losses`}>
            {recap.wins > 0 && <View style={[styles.barWins, { flex: recap.wins }]} />}
            {recap.losses > 0 && <View style={[styles.barLosses, { flex: recap.losses }]} />}
          </View>
        )}

        <View style={styles.figures}>
          {figures.map((figure) => (
            <View key={figure.key} style={styles.figure}>
              <NativeText style={styles.figureValue}>{figure.value}</NativeText>
              <NativeText style={styles.figureWord}>{figure.word}</NativeText>
            </View>
          ))}
        </View>

        {deck && (
          <View style={styles.deck}>
            <ArtThumb src={deck.commander_image_url} />
            <NativeText style={styles.deckName} numberOfLines={1}>
              {deck.deck_name}
            </NativeText>
            {deck.colors.length > 0 && <ManaPips colors={deck.colors} />}
          </View>
        )}

        <Pressable
          accessibilityRole="button"
          onPress={() => void share(recap)}
          style={({ pressed }) => [styles.share, pressed && styles.sharePressed]}
        >
          <Icon name="share" size={18} color={ink.actionPrimaryFg} />
          <NativeText style={styles.shareWords}>Share</NativeText>
        </Pressable>
      </ScrollView>

      <IconButton icon="close" label="Close" variant="scrim" onPress={onClose} style={[styles.close, { top: insets.top + space[2] }]} />
    </View>
  );
}

/**
 * Shows the recap of a season that has just ended, once. Closing it marks it seen on the
 * server; it stays on the Seasons page after that.
 */
export function RecapPrompt() {
  const { player } = useAuth();
  const queryClient = useQueryClient();
  const options = seasonsGetPendingRecapOptions();
  const pending = useQuery({ ...options, enabled: !!player?.current_pod_id, retry: false });
  const seen = useMutation(seasonsMarkRecapSeenMutation());
  const recap = pending.data ?? null;

  if (!recap) return null;

  const dismiss = () => {
    queryClient.setQueryData(options.queryKey, null);
    seen.mutate({ path: { season_number: recap.season.number } });
  };

  return (
    <Modal visible animationType="fade" onRequestClose={dismiss} statusBarTranslucent navigationBarTranslucent>
      <RecapView recap={recap} onClose={dismiss} />
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: ink.bgCanvas },
  fill: { flex: 1 },
  art: { position: 'absolute', left: 0, right: 0, top: 0, height: '66%' },
  close: { position: 'absolute', right: space[4] },
  // Sits at the foot of the screen, clear of the close button when there is no room above it
  body: { flexGrow: 1, justifyContent: 'flex-end', paddingHorizontal: space[6] },
  place: { flexDirection: 'row', alignItems: 'flex-end', gap: space[3] },
  placeNumeral: { fontFamily: type.life.fontFamily, fontSize: 120, lineHeight: 104, letterSpacing: -3.6, color: ink.textPrimary },
  gem: { marginBottom: 24 },
  unranked: { ...type.displayL, color: ink.textPrimary },
  season: { ...type.displayM, color: ink.textSecondary, marginTop: 14 },
  bar: { flexDirection: 'row', gap: 2, height: 10, marginTop: space[5], borderRadius: radius.xs, overflow: 'hidden' },
  barWins: { backgroundColor: ink.accent },
  barLosses: { backgroundColor: ink.lineStrong },
  figures: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 18, rowGap: space[1], marginTop: space[3] },
  figure: { flexDirection: 'row', alignItems: 'baseline', gap: 7 },
  figureValue: { ...type.statM, fontSize: 20, lineHeight: 22, color: ink.textPrimary },
  figureWord: { ...type.bodyS, fontSize: 13, color: ink.textSecondary },
  deck: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    marginTop: space[5],
    padding: 10,
    borderRadius: radius.sm,
    backgroundColor: veil(ink.bgSurface, 0.85),
  },
  deckName: { flex: 1, minWidth: 0, fontFamily: type.displayM.fontFamily, fontSize: 17, lineHeight: 20, color: ink.textPrimary },
  share: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[2],
    height: 52,
    marginTop: 18,
    borderRadius: radius.sm,
    backgroundColor: ink.actionPrimaryBg,
  },
  sharePressed: { backgroundColor: ink.actionPrimaryPressed },
  shareWords: { ...type.title, fontSize: 16, color: ink.actionPrimaryFg },
});
