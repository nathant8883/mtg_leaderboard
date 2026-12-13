import { Image } from 'expo-image';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { makeStyles, useTheme } from '@/theme';
import { IconButton } from '@/ui/Button';
import { useHeroBar } from '@/ui/internal/heroBar';
import { Press, type PressTarget } from '@/ui/internal/Press';
import { alpha, artScrim, artShade, artVeil } from '@/ui/internal/util';
import { Text } from '@/ui/Text';

/** Where the picture is anchored when it is cropped, as percentages from the top and left. */
export interface ArtPosition {
  top: `${number}%`;
  left: `${number}%`;
}

/** Commander art is cropped towards the top, where the face usually is. */
const DEFAULT_POSITION: ArtPosition = { top: '30%', left: '50%' };

/** Whether a picture can be shown: false with no address, or once it has failed to load. */
export function useArt(src: string | null | undefined): { shown: boolean; onError: () => void } {
  const [failed, setFailed] = useState<string | null>(null);
  return { shown: !!src && failed !== src, onError: () => setFailed(src ?? null) };
}

export interface ArtProps extends PressTarget {
  /** The picture's address. Missing or broken draws `fallback`, or a plain block. */
  src?: string | null;
  position?: ArtPosition;
  /** Greys the picture down: a knocked-out seat, a card that is not the subject. */
  muted?: boolean;
  /** `true` for the token scrim that keeps text readable, or a gradient of your own. */
  scrim?: boolean | string;
  /** Shown in place of a missing picture. */
  fallback?: ReactNode;
  /** Drawn over the art (and the scrim). */
  children?: ReactNode;
  /** Names the picture for screen readers. Without it the art is decorative. */
  label?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

/** A box of commander art. Size and shape it with `style`. */
export function Art({ src, position = DEFAULT_POSITION, muted = false, scrim = false, fallback, children, label, testID, style, ...target }: ArtProps) {
  const styles = useStyles();
  const { name, motion } = useTheme();
  const art = useArt(src);
  return (
    <Press {...target} scale={0.98} label={label} plainRole={label ? 'image' : undefined} testID={testID} style={[styles.art, style]}>
      {art.shown && src ? (
        <Image
          source={src}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          contentPosition={position}
          transition={motion.quick}
          recyclingKey={src}
          onError={art.onError}
        />
      ) : (
        fallback
      )}
      {muted ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.veil]} /> : null}
      {scrim ? (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundImage: scrim === true ? artScrim(name) : scrim }]} />
      ) : null}
      {children}
    </Press>
  );
}

export interface ArtThumbProps extends PressTarget {
  src?: string | null;
  /** Default 44. */
  width?: number;
  /** Default: the width. */
  height?: number;
  muted?: boolean;
  label?: string;
  style?: StyleProp<ViewStyle>;
}

/** A small block of commander art for rows. */
export function ArtThumb({ src, width = 44, height = width, muted, label, style, ...target }: ArtThumbProps) {
  const styles = useStyles();
  return <Art {...target} src={src} muted={muted} label={label} style={[styles.thumb, { width, height }, style]} />;
}

export interface ArtHeroProps {
  /** Commander art; or several, side by side in slices of the same width (a night's winners). A missing one leaves its slice plain. */
  art?: string | null | readonly (string | null | undefined)[];
  /** Height below the status bar's safe area. Default 230; the deck page uses 300. */
  height?: number;
  position?: ArtPosition;
  /** Draws the back button. */
  onBack?: () => void;
  /** Default "Back". */
  backLabel?: string;
  /** `IconButton`s with `variant="scrim"`, at the top right. */
  actions?: ReactNode;
  /** Above the title: a crown, a small label. */
  kicker?: ReactNode;
  title?: string;
  /** Under the title: a string, or a row of your own (pips and a name). */
  sub?: ReactNode;
  /** More in the title block, under `sub`. */
  children?: ReactNode;
  /** At the bottom right, beside the title block: a deck's die. */
  badge?: ReactNode;
  /** Runs past the page gutter to the screen edges. Default true. */
  bleed?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** The status bar the mocks are drawn with. Hero heights are measured from the top of that phone. */
const MOCK_STATUS_BAR = 47;

/**
 * The head of a deck, game or player page: full-bleed commander art under a scrim that
 * fades into the page, back and action buttons, a title block. Put it first in a
 * `Screen` with `edges={['left', 'right']}` so the art runs under the status bar.
 */
export function ArtHero({ art, height = 230, position, onBack, backLabel = 'Back', actions, kicker, title, sub, children, badge, bleed = true, style }: ArtHeroProps) {
  const styles = useStyles();
  const { colors, space } = useTheme();
  const insets = useSafeAreaInsets();
  const full = height - MOCK_STATUS_BAR + insets.top;
  // The screen keeps the status bar readable: light over the art, the page's own once the art has scrolled away
  useHeroBar(full);
  // Top wash for the buttons, clear over the face, then into the page
  const scrim = `linear-gradient(180deg, ${alpha(artShade, 0.35)} 0%, ${alpha(artShade, 0)} 30%, ${alpha(artShade, 0.2)} 55%, ${colors.bgCanvas} 100%)`;
  return (
    <View style={[{ height: full }, bleed && styles.bleed, style]}>
      {Array.isArray(art) ? (
        <View style={[StyleSheet.absoluteFill, styles.strip]}>
          {art.map((src, index) => (
            <Art key={index} src={src} position={position ?? { top: '22%', left: '50%' }} style={styles.slice} />
          ))}
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundImage: scrim }]} />
        </View>
      ) : (
        <Art src={art as string | null | undefined} position={position ?? { top: '25%', left: '50%' }} scrim={scrim} style={StyleSheet.absoluteFill} />
      )}
      {onBack || actions ? (
        <View style={[styles.heroNav, { top: Math.max(insets.top, space[2]) }]}>
          {onBack ? <IconButton icon="back" label={backLabel} variant="scrim" onPress={onBack} /> : <View />}
          <View style={styles.heroActions}>{actions}</View>
        </View>
      ) : null}
      {badge ? <View style={styles.heroBadge}>{badge}</View> : null}
      <View style={[styles.heroOver, badge ? styles.heroOverBadged : null]}>
        {kicker ? <View style={styles.heroKicker}>{kicker}</View> : null}
        {title ? (
          <Text variant="displayL" accessibilityRole="header" numberOfLines={2}>
            {title}
          </Text>
        ) : null}
        {typeof sub === 'string' ? (
          <Text variant="bodyS" color="textSecondary" numberOfLines={1} style={styles.heroSub}>
            {sub}
          </Text>
        ) : sub ? (
          <View style={[styles.heroSub, styles.heroSubRow]}>{sub}</View>
        ) : null}
        {children}
      </View>
    </View>
  );
}

const useStyles = makeStyles(({ colors, space }) => ({
  art: { backgroundColor: colors.bgRaised, overflow: 'hidden' },
  // Stands in for a greyscale filter, which iOS does not draw
  veil: { backgroundColor: alpha(artVeil, 0.62) },
  thumb: { borderRadius: 6, flexShrink: 0 },
  bleed: { marginHorizontal: -space.gutter },
  strip: { flexDirection: 'row', gap: 2, backgroundColor: colors.bgCanvas },
  slice: { flex: 1 },
  heroNav: {
    position: 'absolute',
    left: space[3],
    right: space[3],
    zIndex: 2,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  heroActions: { flexDirection: 'row', gap: space[2] },
  heroOver: { position: 'absolute', left: space.gutter, right: space.gutter, bottom: 6 },
  heroOverBadged: { right: space.gutter + 76 },
  heroBadge: { position: 'absolute', right: space.gutter - 14, bottom: -6, zIndex: 1 },
  heroKicker: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 },
  heroSub: { marginTop: 2 },
  heroSubRow: { flexDirection: 'row', alignItems: 'center', gap: space[2], marginTop: space[1] },
}));
