import { initial, type Rarity } from '@podpal/core';
import { Image } from 'expo-image';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { makeStyles, useTheme } from '@/theme';
import { Press, type PressTarget } from '@/ui/internal/Press';
import { Ring } from '@/ui/internal/Ring';
import { rarityColor } from '@/ui/Mana';
import { Text } from '@/ui/Text';

/** `s` 28, `m` 40, `l` 72, or any size in points. */
export type AvatarSize = 's' | 'm' | 'l' | number;

export interface AvatarProps {
  /** Whose face it is: read by screen readers, and the source of the initial. */
  name: string;
  /** A photo's address, or several to try in order (`avatarSrc`). None, or all broken, draws the initial. */
  src?: string | readonly string[] | null;
  /** Default `m`. */
  size?: AvatarSize;
  /** The signed-in player: an accent ring. */
  me?: boolean;
  /** A rarity ring, for the podium. Wins over `me`. */
  ring?: Rarity;
  /** `accent` fills it with the accent (the chosen pod); `plain` has no fill (an icon in a ring). */
  tone?: 'default' | 'accent' | 'plain';
  /** Cuts the avatar out of what it sits on with a ring of that surface: over art, or overlapping another face. */
  cutout?: 'canvas' | 'surface' | 'raised';
  /** Default 2. */
  cutoutWidth?: number;
  /** Hidden from screen readers: the name is written beside it. */
  decorative?: boolean;
  /** Shown in place of the initial: an icon. */
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
}

/** A person: their photo, or their initial in a ring. */
export function Avatar({ name, src, size = 'm', me = false, ring, tone = 'default', cutout, cutoutWidth = 2, decorative = false, children, style }: AvatarProps) {
  const styles = useStyles();
  const { colors, size: sizes, radius, motion } = useTheme();
  const [failed, setFailed] = useState<readonly string[]>([]);

  const side = size === 's' ? sizes.avatarS : size === 'm' ? sizes.avatarM : size === 'l' ? sizes.avatarL : size;
  const candidates = typeof src === 'string' ? [src] : (src ?? []);
  const photo = candidates.find((url) => !!url && !failed.includes(url));

  const ringColor = ring ? rarityColor(colors, ring) : me ? colors.accent : colors.lineStrong;
  const ringWidth = ring ? 2 : me ? 1.5 : 1;

  const face = (
    <View
      style={[styles.avatar, { width: side, height: side }, tone === 'accent' && styles.accent, tone === 'plain' && styles.plain, !cutout && style]}
      accessible={!decorative}
      accessibilityRole={decorative ? undefined : 'image'}
      accessibilityLabel={decorative ? undefined : name}
      importantForAccessibility={decorative ? 'no-hide-descendants' : undefined}
      accessibilityElementsHidden={decorative}
    >
      {photo ? (
        <Image
          source={photo}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          transition={motion.quick}
          recyclingKey={photo}
          onError={() => setFailed((urls) => [...urls, photo])}
        />
      ) : (
        (children ?? (
          <Text style={[styles.initial, { fontSize: side * 0.45, lineHeight: side * 0.6 }, tone === 'accent' && { color: colors.textInverse }]}>
            {initial(name)}
          </Text>
        ))
      )}
      <Ring color={ringColor} width={ringWidth} radius={radius.full} />
    </View>
  );
  if (!cutout) return face;
  const surface = cutout === 'canvas' ? colors.bgCanvas : cutout === 'raised' ? colors.bgRaised : colors.bgSurface;
  // The ring sits outside the face and takes no room, like the design's outer shadow
  return <View style={[styles.cutout, { borderColor: surface, borderWidth: cutoutWidth, margin: -cutoutWidth }, style]}>{face}</View>;
}

/** One face in a stack. With `onPress` or `href` the face can be pressed, and the stack is read face by face. */
export interface AvatarStackPerson extends PressTarget {
  name: string;
  src?: string | readonly string[] | null;
  me?: boolean;
  /** List key. Default: the name and position. */
  key?: string;
}

export interface AvatarStackProps {
  people: readonly AvatarStackPerson[];
  /** Faces shown; the rest are counted. Default 5. */
  max?: number;
  /** People who are not in the list but belong in the count. */
  more?: number;
  /** Default `s`. */
  size?: AvatarSize;
  /** What the stack sits on: each face is cut out of it. Default `surface`. */
  on?: 'surface' | 'canvas' | 'raised';
  /** Faces side by side, this far apart, in place of overlapping: a strip of faces to press. */
  gap?: number;
  style?: StyleProp<ViewStyle>;
}

/** Overlapping faces with "+N" for the rest. */
export function AvatarStack({ people, max = 5, more = 0, size = 's', on = 'surface', gap, style }: AvatarStackProps) {
  const styles = useStyles();
  const shown = people.slice(0, max);
  const rest = people.length - shown.length + more;
  const label = [...shown.map((person) => person.name), rest > 0 ? `${rest} more` : null].filter(Boolean).join(', ');
  const pressable = shown.some((person) => person.onPress || person.onLongPress || person.href);
  const spread = gap != null;
  return (
    <View style={[styles.stack, spread && { gap, flexWrap: 'wrap' }, style]} accessible={!pressable} accessibilityLabel={pressable ? undefined : label}>
      {shown.map((person, index) => {
        const key = person.key ?? `${person.name}-${index}`;
        const overlap = !spread && index > 0 && styles.stackOverlap;
        const face = (
          <Avatar
            key={key}
            name={person.name}
            src={person.src}
            me={person.me}
            size={size}
            cutout={spread ? undefined : on}
            decorative
            style={pressable ? undefined : overlap}
          />
        );
        if (!pressable) return face;
        return (
          <Press
            key={key}
            onPress={person.onPress}
            onLongPress={person.onLongPress}
            href={person.href}
            disabled={person.disabled}
            label={person.name}
            plainRole="image"
            style={[styles.stackFace, overlap]}
          >
            {face}
          </Press>
        );
      })}
      {rest > 0 ? <Text style={styles.stackMore}>+{rest}</Text> : null}
    </View>
  );
}

const useStyles = makeStyles(({ colors, radius, type }) => ({
  avatar: {
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    overflow: 'hidden',
    borderRadius: radius.full,
    backgroundColor: colors.bgRaised,
  },
  accent: { backgroundColor: colors.accent },
  plain: { backgroundColor: 'transparent' },
  initial: { fontFamily: type.displayM.fontFamily, color: colors.textPrimary, textAlign: 'center' },
  stack: { flexDirection: 'row', alignItems: 'center' },
  cutout: { borderRadius: radius.full },
  stackFace: { borderRadius: radius.full },
  // Faces overlap by 6, as in the mocks: 2 of cut-out and 6 more
  stackOverlap: { marginLeft: -8 },
  stackMore: { marginLeft: 12, fontFamily: type.title.fontFamily, fontSize: 12, lineHeight: 16, color: colors.textTertiary },
}));
