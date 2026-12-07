import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { tint } from '@/features/tracker/parts';
import { makeStyles, useTheme } from '@/theme';

/** The wall's pictures, three to a row, in the design's order (assets/images/login-art) */
const WALL: number[] = [
  require('@/assets/images/login-art/teysa-karlov.jpg'),
  require('@/assets/images/login-art/xenagos-god-of-revels.jpg'),
  require('@/assets/images/login-art/zur-the-enchanter.jpg'),
  require('@/assets/images/login-art/krenko-mob-boss.jpg'),
  require('@/assets/images/login-art/narset-enlightened-maste.jpg'),
  require('@/assets/images/login-art/yidris-maelstrom-wielder.jpg'),
  require('@/assets/images/login-art/kozilek-the-great-distor.jpg'),
  require('@/assets/images/login-art/marath-will-of-the-wild.jpg'),
  require('@/assets/images/login-art/rakdos-lord-of-riots.jpg'),
  require('@/assets/images/login-art/niv-mizzet-parun.jpg'),
  require('@/assets/images/login-art/the-mimeoplasm.jpg'),
  require('@/assets/images/login-art/rhys-the-redeemed.jpg'),
];

const HEIGHT = 560;
const ROW = 140;
const GAP = 3;

/** The art wall behind sign-in: tilted, dimmed, and run out into the page by a scrim */
export function ArtWall() {
  const styles = useStyles();
  const { colors } = useTheme();
  const rows = [0, 1, 2, 3].map((row) => WALL.slice(row * 3, row * 3 + 3));
  // The page's own colour over the wall: a wash at the top, the page itself from 72% down
  const scrim = `linear-gradient(180deg, ${tint(colors.bgCanvas, 0.2)} 0%, ${tint(colors.bgCanvas, 0.55)} 45%, ${colors.bgCanvas} 72%)`;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants">
      <View style={styles.wall}>
        {rows.map((row, index) => (
          <View key={index} style={styles.row}>
            {row.map((art) => (
              <View key={art} style={styles.tile}>
                <Image source={art} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition={{ top: '30%', left: '50%' }} />
                <View style={[StyleSheet.absoluteFill, styles.dim]} />
              </View>
            ))}
          </View>
        ))}
      </View>
      <View style={[StyleSheet.absoluteFill, { backgroundImage: scrim }]} />
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  wall: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: HEIGHT,
    gap: GAP,
    transformOrigin: '50% 40%',
    transform: [{ rotate: '-6deg' }, { scale: 1.25 }],
  },
  row: { height: ROW, flexDirection: 'row', gap: GAP },
  tile: { flex: 1, overflow: 'hidden', borderRadius: 6, backgroundColor: colors.bgRaised },
  // The pictures sit back a quarter of the way into the dark
  dim: { backgroundColor: colors.bgSunken, opacity: 0.25 },
}));
