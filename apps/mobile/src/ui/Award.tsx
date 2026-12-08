import { rarityForPlace } from '@podpal/core';
import { Image } from 'expo-image';
import { useId, useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Defs, LinearGradient, Polygon, Stop } from 'react-native-svg';

import { makeStyles, useTheme, type ThemeColors } from '@/theme';
import { useArt } from '@/ui/Art';
import { Icon, type IconName } from '@/ui/Icon';
import { Press, type PressTarget } from '@/ui/internal/Press';
import { Text } from '@/ui/Text';

/** What the coin is struck in: a rarity for a placing (gold, silver, bronze), `peak` for peak Elo, `plain` for anything else. */
export type CoinTone = 'mythic' | 'rare' | 'uncommon' | 'common' | 'peak' | 'plain';

export interface AwardCoinProps {
  /** Default: by `place` (1 mythic, 2 rare, 3 uncommon), otherwise `plain`. */
  tone?: CoinTone;
  /** 1 to 3 sets the tone. */
  place?: number | null;
  /** Fills the coin: a deck's or an event's picture. */
  art?: string | null;
  /** In the middle: a crown for the champion, the bolt for peak Elo. */
  icon?: IconName;
  /** In the middle when there is no icon and no art: the numeral of a placing. */
  children?: ReactNode;
  /** `card` is the upright card shape of a deck placing. */
  shape?: 'coin' | 'card';
  /** The season on the ribbon under the coin: "S1". */
  tag?: string;
  /** From the Founder's Season: a star on the ribbon in place of a season. */
  founder?: boolean;
  /** A number at the corner: an event placing. */
  medal?: number | string;
  /** `m` is 60 (default); `l` 104 heads the badge sheet. */
  size?: 'm' | 'l';
  style?: StyleProp<ViewStyle>;
}

interface Metal {
  hi: string;
  body: string;
  lo: string;
}

/** `#rrggbb` mixed toward black: `amount` of the colour is kept. */
function towardBlack(hex: string, amount: number): string {
  const value = parseInt(hex.slice(1, 7), 16);
  const channel = (shift: number) => Math.round(((value >> shift) & 255) * amount);
  return `rgb(${channel(16)}, ${channel(8)}, ${channel(0)})`;
}

function metalOf(colors: ThemeColors, tone: CoinTone): Metal {
  switch (tone) {
    case 'mythic':
      return { hi: colors.metalGoldHi, body: colors.metalGold, lo: colors.metalGoldLo };
    case 'rare':
      return { hi: colors.metalSilverHi, body: colors.metalSilver, lo: colors.metalSilverLo };
    case 'uncommon':
      return { hi: colors.metalBronzeHi, body: colors.metalBronze, lo: colors.metalBronzeLo };
    case 'peak':
      return { hi: colors.metalVioletHi, body: colors.metalViolet, lo: colors.metalVioletLo };
    default:
      return { hi: colors.textTertiary, body: colors.lineStrong, lo: colors.bgRaised };
  }
}

/** The season on a swallowtail ribbon of the coin's metal: drawn once it knows its width. */
function Ribbon({ metal, large, children }: { metal: Metal; large: boolean; children: ReactNode }) {
  const styles = useStyles();
  const [width, setWidth] = useState(0);
  // Each ribbon its own gradient: in a browser every id shares the page
  const gradient = `ribbon-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const height = large ? 20 : 16;
  const notch = 5;
  return (
    <View style={[styles.ribbon, large && styles.ribbonLarge]} pointerEvents="none">
      <View style={[styles.ribbonBody, { height, minWidth: large ? 40 : 30, paddingHorizontal: large ? 12 : 9 }]} onLayout={(event) => setWidth(Math.round(event.nativeEvent.layout.width))}>
        {width > 0 ? (
          <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
            <Defs>
              <LinearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={metal.hi} />
                <Stop offset="0.55" stopColor={metal.body} />
                <Stop offset="1" stopColor={metal.lo} />
              </LinearGradient>
            </Defs>
            <Polygon
              points={`0,0 ${width},0 ${width - notch},${height / 2} ${width},${height} 0,${height} ${notch},${height / 2}`}
              fill={`url(#${gradient})`}
            />
          </Svg>
        ) : null}
        {children}
      </View>
    </View>
  );
}

/** A badge's coin: a metal rim lit from the top left round a dark enamel face, the season on a ribbon below. */
export function AwardCoin({ tone, place, art, icon, children, shape = 'coin', tag, founder = false, medal, size = 'm', style }: AwardCoinProps) {
  const styles = useStyles();
  const { colors, radius } = useTheme();
  const image = useArt(art);
  const large = size === 'l';

  const resolved: CoinTone = tone ?? (place != null && place >= 1 && place <= 3 ? rarityForPlace(place) : 'plain');
  const metal = metalOf(colors, resolved);
  const ink = metal.lo.startsWith('#') ? towardBlack(metal.lo, 0.4) : colors.textInverse;
  const filled = image.shown && !!art;

  const side = large ? 104 : 60;
  const card = shape === 'card';
  const box = card ? { width: large ? 80 : 46, height: large ? 108 : 62, borderRadius: large ? 10 : 6 } : { width: side, height: side, borderRadius: radius.full };
  const rim = card ? (large ? 5 : 3) : large ? 6 : 4;
  const inner = card ? (large ? 6 : 4) : radius.full;
  const face = metal.lo.startsWith('#')
    ? `radial-gradient(circle at 50% 28%, ${towardBlack(metal.lo, 0.48)}, ${towardBlack(metal.lo, 0.16)} 78%)`
    : `radial-gradient(circle at 50% 28%, ${colors.bgRaised}, ${colors.bgSunken} 78%)`;

  return (
    <View
      style={[
        styles.coin,
        large ? styles.shadowLarge : styles.shadow,
        box,
        { backgroundImage: `linear-gradient(150deg, ${metal.hi} 0%, ${metal.body} 42%, ${metal.lo} 100%)` },
        card && !large && styles.cardMargin,
        style,
      ]}
    >
      <View style={[styles.face, { top: rim, left: rim, right: rim, bottom: rim, borderRadius: inner, backgroundImage: face }]}>
        {filled ? (
          <Image source={art} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition={{ top: '25%', left: '50%' }} recyclingKey={art} onError={image.onError} />
        ) : null}
      </View>
      {filled ? null : icon ? (
        // In its own view so it draws over the face in a browser too
        <View style={styles.struck}>
          <Icon name={icon} size={large ? 44 : 26} color={metal.hi} />
        </View>
      ) : children != null ? (
        <Text style={[styles.numeral, large && styles.numeralLarge, { color: metal.hi }]}>{children}</Text>
      ) : null}
      {founder ? (
        <Ribbon metal={metal} large={large}>
          <View accessible accessibilityLabel="Founder's Season">
            <Icon name="star" size={large ? 13 : 10} color={ink} />
          </View>
        </Ribbon>
      ) : tag ? (
        <Ribbon metal={metal} large={large}>
          <Text style={[styles.ribbonText, large && styles.ribbonTextLarge, { color: ink }]}>{tag}</Text>
        </Ribbon>
      ) : null}
      {medal != null ? (
        <View style={[styles.medal, { backgroundImage: `linear-gradient(150deg, ${metal.hi}, ${metal.body} 50%, ${metal.lo})` }]}>
          <Text style={[styles.medalText, { color: ink }]}>{medal}</Text>
        </View>
      ) : null}
    </View>
  );
}

export interface AwardProps extends PressTarget {
  /** The coin, as `AwardCoin` takes it. */
  coin: AwardCoinProps;
  title: string;
  /** One line under the title: the season, the deck, the event. */
  sub?: string;
  accessibilityLabel?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

/** A badge on the shelf: coin, title, one line under. */
export function Award({ coin, title, sub, accessibilityLabel, testID, style, ...target }: AwardProps) {
  const styles = useStyles();
  return (
    <Press {...target} scale={0.98} label={accessibilityLabel ?? [title, sub].filter(Boolean).join(', ')} plainRole="image" testID={testID} style={[styles.award, style]}>
      <AwardCoin {...coin} />
      <Text style={styles.awardTitle} numberOfLines={1}>
        {title}
      </Text>
      {sub ? (
        <Text variant="caption" color="textSecondary" numberOfLines={1} style={styles.awardSub}>
          {sub}
        </Text>
      ) : null}
    </Press>
  );
}

export interface BadgeShelfProps {
  /** `Award`s. */
  children: ReactNode;
  /** Runs past the page gutter to the screen edges. Default true. */
  bleed?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** Awards in a row that scrolls sideways. */
export function BadgeShelf({ children, bleed = true, style }: BadgeShelfProps) {
  const styles = useStyles();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={[styles.shelf, bleed && styles.bleed, style]}
      contentContainerStyle={[styles.shelfContent, bleed && styles.bleedContent]}
    >
      {children}
    </ScrollView>
  );
}

const useStyles = makeStyles(({ colors, radius, space, type }) => ({
  coin: { alignItems: 'center', justifyContent: 'center' },
  shadow: { boxShadow: '0 6px 14px rgba(0, 0, 0, 0.35)' },
  shadowLarge: { boxShadow: '0 10px 26px rgba(0, 0, 0, 0.45)' },
  cardMargin: { marginHorizontal: 7 },
  // The enamel face inside the rim: dark in both themes, as a coin is the same in any light
  face: {
    position: 'absolute',
    overflow: 'hidden',
    boxShadow: 'inset 0 2px 3px rgba(0, 0, 0, 0.5), 0 1px 0 rgba(255, 255, 255, 0.18)',
  },
  struck: { filter: [{ dropShadow: { offsetX: 0, offsetY: 1, standardDeviation: 0, color: 'rgba(0, 0, 0, 0.65)' } }] },
  numeral: {
    fontFamily: type.displayM.fontFamily,
    fontSize: 26,
    lineHeight: 32,
    textAlign: 'center',
    textShadowColor: 'rgba(0, 0, 0, 0.65)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 0,
  },
  numeralLarge: { fontSize: 46, lineHeight: 56 },
  ribbon: { position: 'absolute', left: 0, right: 0, bottom: -8, alignItems: 'center' },
  ribbonLarge: { bottom: -10 },
  ribbonBody: { alignItems: 'center', justifyContent: 'center' },
  ribbonText: { fontFamily: type.title.fontFamily, fontSize: 10, lineHeight: 12, letterSpacing: 0.4 },
  ribbonTextLarge: { fontSize: 12, lineHeight: 14 },
  medal: {
    position: 'absolute',
    right: -6,
    bottom: -6,
    width: 26,
    height: 26,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.full,
    // The cut-out between the medal and the coin
    borderWidth: 2,
    borderColor: colors.bgCanvas,
  },
  medalText: { fontFamily: type.title.fontFamily, fontSize: 12, lineHeight: 14 },
  award: { width: 68, alignItems: 'center' },
  awardTitle: { marginTop: space[3], fontFamily: type.title.fontFamily, fontSize: 13, lineHeight: 16, color: colors.textPrimary },
  awardSub: { maxWidth: '100%' },
  shelf: { flexGrow: 0 },
  shelfContent: { gap: 14, paddingTop: 2, paddingBottom: space[1] },
  bleed: { marginHorizontal: -space.gutter },
  bleedContent: { paddingHorizontal: space.gutter },
}));
