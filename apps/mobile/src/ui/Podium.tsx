import type { Rarity } from '@podpal/core';
import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { makeStyles, useTheme } from '@/theme';
import { Avatar } from '@/ui/Avatar';
import { Icon } from '@/ui/Icon';
import { Press, type PressTarget } from '@/ui/internal/Press';
import { elevationStyle } from '@/ui/internal/util';
import { EloDelta, Group } from '@/ui/Rows';
import { Text } from '@/ui/Text';

/** One step of the podium. */
export interface PodiumPlace extends PressTarget {
  name: string;
  src?: string | readonly string[] | null;
  /** The figure on the plinth: a rating, event points. Name it with `Podium`'s `word`. */
  value: number | string;
  /** Its change, under it. */
  delta?: number | null;
}

export interface PodiumProps {
  /** First, second, third, in that order. A missing place leaves its step empty. */
  places: readonly (PodiumPlace | null | undefined)[];
  /** What the figures are, for screen readers. Default "Elo". */
  word?: string;
  /** `Row`s for the rest, attached under the plinths. */
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
}

const STEPS: readonly { place: 1 | 2 | 3; rarity: Rarity; avatar: number; plinth: number; grow: number }[] = [
  { place: 2, rarity: 'rare', avatar: 64, plinth: 78, grow: 1 },
  { place: 1, rarity: 'mythic', avatar: 84, plinth: 104, grow: 1.15 },
  { place: 3, rarity: 'uncommon', avatar: 64, plinth: 62, grow: 1 },
];

/** The top three on plinths: ringed avatars, a crown on first, the figure and its change. */
export function Podium({ places, word = 'Elo', children, style }: PodiumProps) {
  const styles = useStyles();
  const { colors, name: themeName } = useTheme();
  return (
    <View style={style}>
      <View style={styles.podium}>
        {STEPS.map((step) => {
          const entry = places[step.place - 1];
          if (!entry) return <View key={step.place} style={{ flex: step.grow }} />;
          const { name, src, value, delta, ...target } = entry;
          return (
            <Press
              key={step.place}
              {...target}
              scale={0.98}
              label={`Place ${step.place}, ${name}, ${word} ${value}`}
              style={[styles.step, { flex: step.grow }]}
            >
              {step.place === 1 ? (
                <View style={styles.crown}>
                  <Icon name="crown" size={22} color={colors.accent} />
                </View>
              ) : null}
              <Avatar name={name} src={src} size={step.avatar} ring={step.rarity} decorative />
              <View style={[styles.plinth, elevationStyle(themeName, 1), { height: step.plinth }]}>
                <Text variant="title" numberOfLines={1} style={styles.name}>
                  {name}
                </Text>
                <Text style={styles.value}>{value}</Text>
                <EloDelta value={delta} />
              </View>
            </Press>
          );
        })}
      </View>
      {children ? <Group attached>{children}</Group> : null}
    </View>
  );
}

const useStyles = makeStyles(({ colors, radius, space, type }) => ({
  podium: { flexDirection: 'row', alignItems: 'flex-end', gap: space[2] },
  step: { alignItems: 'center', gap: space[2], minWidth: 0 },
  crown: { marginBottom: -space[1] },
  plinth: {
    alignSelf: 'stretch',
    alignItems: 'center',
    gap: space[1],
    paddingTop: 10,
    paddingHorizontal: space[1],
    borderTopLeftRadius: radius.sm,
    borderTopRightRadius: radius.sm,
    backgroundColor: colors.bgSurface,
  },
  name: { maxWidth: '100%' },
  value: { fontFamily: type.statM.fontFamily, fontSize: 24, lineHeight: 26, letterSpacing: -0.24, color: colors.textPrimary, fontVariant: ['tabular-nums'] },
}));
