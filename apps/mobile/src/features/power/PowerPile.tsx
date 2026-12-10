import { PILE_DROP, PILE_PIN, PILE_STEP, pileDropDelay, powerPile, type PileSpot, type PowerRankedDeck } from '@podpal/core';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withSequence, withTiming } from 'react-native-reanimated';

import { makeStyles } from '@/theme';
import { alpha, Art, artInk, BracketBand } from '@/ui';

interface PowerPileProps {
  /** Every deck the rankings hold. */
  decks: readonly PowerRankedDeck[];
  viewerId: string | null;
  /** Mine: the rest of the pod stays on the map, greyed. */
  mineOnly: boolean;
  /** Where a recent precon sits. */
  mark?: number | null;
  /** Drop the pins in: the screen has just opened. */
  drop: boolean;
}

/** The pod map: every deck as its commander's art, piled on the bracket band where its power sits. */
export function PowerPile({ decks, viewerId, mineOnly, mark = null, drop }: PowerPileProps) {
  const styles = useStyles();
  const [width, setWidth] = useState(0);
  const pile = powerPile(decks, width);
  const byId = new Map(decks.map((deck) => [deck.deck_id, deck]));
  return (
    <BracketBand mark={mark} style={styles.map}>
      <View style={{ height: width > 0 ? pile.height : PILE_STEP }} onLayout={(event) => setWidth(Math.round(event.nativeEvent.layout.width))}>
        {width > 0
          ? pile.spots.map((spot) => {
              const deck = byId.get(spot.deck_id)!;
              const mine = viewerId != null && deck.player_id === viewerId;
              return <Pin key={spot.deck_id} spot={spot} art={deck.commander_image_url} mine={mine} dim={mineOnly && !mine} drop={drop} />;
            })
          : null}
      </View>
    </BracketBand>
  );
}

// The fall overshoots its place by 6% at 70% of the way, each leg a cubic ease-out (core's pileBounce)
const OUT = Easing.out(Easing.cubic);
const MOVE = { duration: 300, easing: OUT };

function Pin({ spot, art, mine, dim, drop }: { spot: PileSpot; art: string | null; mine: boolean; dim: boolean; drop: boolean }) {
  const styles = useStyles();
  const ring = mine ? 4 : 2;
  const left = useSharedValue(spot.left);
  const bottom = useSharedValue(spot.level * PILE_STEP);
  const fall = useSharedValue(drop ? -PILE_DROP.fall : 0);
  const shown = useSharedValue(drop ? 0 : 1);
  const grey = useSharedValue(dim ? 1 : 0);

  useEffect(() => {
    if (!drop) return;
    const delay = pileDropDelay(spot);
    fall.set(
      withDelay(
        delay,
        withSequence(
          withTiming(PILE_DROP.fall * 0.06, { duration: PILE_DROP.run * 0.7, easing: OUT }),
          withTiming(0, { duration: PILE_DROP.run * 0.3, easing: OUT }),
        ),
      ),
    );
    shown.set(withDelay(delay, withTiming(1, { duration: PILE_DROP.run / 3, easing: Easing.linear })));
    // Only when the pin first appears
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    left.set(withTiming(spot.left, MOVE));
    bottom.set(withTiming(spot.level * PILE_STEP, MOVE));
  }, [spot.left, spot.level, left, bottom]);

  useEffect(() => {
    grey.set(withTiming(dim ? 1 : 0, { duration: 200 }));
  }, [dim, grey]);

  const place = useAnimatedStyle(() => ({
    left: left.get() - ring,
    bottom: bottom.get() - ring,
    opacity: shown.get(),
    transform: [{ translateY: fall.get() }],
  }));
  const veil = useAnimatedStyle(() => ({ opacity: grey.get() }));

  return (
    <Animated.View style={[styles.pin, mine ? styles.pinMine : styles.pinOther, place]}>
      <View style={styles.cutout}>
        <Art src={art} position={ART_POSITION} style={styles.art} />
        {dim ? <View pointerEvents="none" style={[styles.over, styles.colourless]} /> : null}
        <Animated.View pointerEvents="none" style={[styles.over, styles.darker, veil]} />
      </View>
    </Animated.View>
  );
}

const ART_POSITION = { top: '25%', left: '50%' } as const;
const PIN = PILE_PIN;

const useStyles = makeStyles(({ colors }) => ({
  map: { marginTop: 22 },
  pin: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  // Each pin is cut out of the canvas by 2, and yours ringed in the accent past that
  pinOther: { width: PIN + 4, height: PIN + 4, borderRadius: (PIN + 4) / 2, backgroundColor: colors.bgCanvas },
  pinMine: { width: PIN + 8, height: PIN + 8, borderRadius: (PIN + 8) / 2, backgroundColor: colors.accent, zIndex: 2 },
  cutout: {
    width: PIN + 4,
    height: PIN + 4,
    borderRadius: (PIN + 4) / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bgCanvas,
    isolation: 'isolate',
  },
  art: { width: PIN, height: PIN, borderRadius: PIN / 2 },
  // Greyed as the web map is (grayscale, then 45% brightness): the colour taken out, then darkened
  over: { position: 'absolute', left: 2, top: 2, width: PIN, height: PIN, borderRadius: PIN / 2 },
  colourless: { backgroundColor: artInk.secondary, mixBlendMode: 'saturation' },
  darker: { backgroundColor: alpha(artInk.canvas, 0.55) },
}));
