import { rarityForPlace } from '@podpal/core';
import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { makeStyles, useTheme } from '@/theme';
import { useArt } from '@/ui/Art';
import { Icon, type IconName } from '@/ui/Icon';
import { Press, type PressTarget } from '@/ui/internal/Press';
import { Ring } from '@/ui/internal/Ring';
import { onArt, onArtInverse } from '@/ui/internal/util';
import { rarityColor } from '@/ui/Mana';
import { Text } from '@/ui/Text';

/** What the coin's ring says: a rarity for a placing, `peak` for peak Elo, `plain` for anything else. */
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
  /** Under the coin: "S1", "F". */
  tag?: string;
  /** A number at the corner: an event placing. */
  medal?: number | string;
  /** `m` is 60 (default); `l` 104 heads the badge sheet. */
  size?: 'm' | 'l';
  style?: StyleProp<ViewStyle>;
}

/** A badge's coin. */
export function AwardCoin({ tone, place, art, icon, children, shape = 'coin', tag, medal, size = 'm', style }: AwardCoinProps) {
  const styles = useStyles();
  const { colors, radius } = useTheme();
  const image = useArt(art);
  const large = size === 'l';

  const resolved: CoinTone = tone ?? (place != null && place >= 1 && place <= 3 ? rarityForPlace(place) : 'plain');
  const ring = resolved === 'peak' ? colors.textSecondary : resolved === 'plain' ? colors.lineStrong : rarityColor(colors, resolved);
  const filled = image.shown && !!art;
  const ink = filled ? onArt : resolved === 'peak' ? colors.accent : ring;

  const side = large ? 104 : 60;
  const box = shape === 'card' ? { width: large ? 80 : 46, height: large ? 108 : 62, borderRadius: large ? 8 : 5 } : { width: side, height: side, borderRadius: radius.full };
  const ringWidth = large ? 5 : 3;

  return (
    <View style={[styles.coin, large ? styles.shadowLarge : styles.shadow, box, shape === 'card' && !large && styles.cardMargin, style]}>
      <View style={[StyleSheet.absoluteFill, styles.face, { borderRadius: box.borderRadius }]}>
        {filled ? (
          <Image source={art} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition={{ top: '25%', left: '50%' }} recyclingKey={art} onError={image.onError} />
        ) : null}
        <Ring color={ring} width={ringWidth} radius={box.borderRadius} />
      </View>
      {filled ? null : icon ? (
        // In its own view so it draws over the face in a browser too
        <View>
          <Icon name={icon} size={large ? 44 : 26} color={ink} />
        </View>
      ) : children != null ? (
        <Text style={[styles.numeral, large && styles.numeralLarge, { color: ink }]}>{children}</Text>
      ) : null}
      {tag ? (
        <View style={[styles.tag, large && styles.tagLarge]}>
          <View style={[styles.tagBox, large && styles.tagBoxLarge]}>
            <Ring color={ring} radius={6} />
            <Text style={[styles.tagText, large && styles.tagTextLarge]}>{tag}</Text>
          </View>
        </View>
      ) : null}
      {medal != null ? (
        <View style={[styles.medal, { backgroundColor: ring }]}>
          <Text style={styles.medalText}>{medal}</Text>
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
  face: {
    overflow: 'hidden',
    backgroundColor: colors.bgSurface,
    backgroundImage: `radial-gradient(circle at 50% 35%, ${colors.bgRaised}, ${colors.bgSurface})`,
  },
  numeral: { fontFamily: type.displayM.fontFamily, fontSize: 26, lineHeight: 32, textAlign: 'center' },
  numeralLarge: { fontSize: 46, lineHeight: 56 },
  tag: { position: 'absolute', left: 0, right: 0, bottom: -7, alignItems: 'center' },
  tagLarge: { bottom: -9 },
  tagBox: { paddingVertical: 2, paddingHorizontal: 6, borderRadius: 6, backgroundColor: colors.bgCanvas },
  tagBoxLarge: { paddingVertical: 3, paddingHorizontal: space[2] },
  tagText: { fontFamily: type.title.fontFamily, fontSize: 10, lineHeight: 12, letterSpacing: 0.2, color: colors.textPrimary },
  tagTextLarge: { fontSize: 12, lineHeight: 14 },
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
  medalText: { fontFamily: type.title.fontFamily, fontSize: 12, lineHeight: 14, color: onArtInverse },
  award: { width: 68, alignItems: 'center' },
  awardTitle: { marginTop: space[3], fontFamily: type.title.fontFamily, fontSize: 13, lineHeight: 16, color: colors.textPrimary },
  awardSub: { maxWidth: '100%' },
  shelf: { flexGrow: 0 },
  shelfContent: { gap: 14, paddingTop: 2, paddingBottom: space[1] },
  bleed: { marginHorizontal: -space.gutter },
  bleedContent: { paddingHorizontal: space.gutter },
}));
