import { LEARN_TITLE } from '@podpal/core';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { makeStyles, useTheme } from '@/theme';
import { elevationStyle, Icon, Press, Text } from '@/ui';

/** Everyone's way into How PodPal works: the three-cards mark, the title and a chevron. */
export function LearnCard({ style }: { style?: StyleProp<ViewStyle> }) {
  const styles = useStyles();
  const { colors, name } = useTheme();
  return (
    <Press href="/learn" role="button" label={LEARN_TITLE} scale={0.98} style={[styles.card, elevationStyle(name, 1), style]} testID="learn-card">
      <LearnMark />
      <Text variant="title" style={styles.title} numberOfLines={1}>
        {LEARN_TITLE}
      </Text>
      <Icon name="next" size={18} color={colors.textTertiary} />
    </Press>
  );
}

/** Three cards in blue, red and green, fanned in a raised tile. */
export function LearnMark() {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <View style={styles.thumb}>
      <View style={[styles.mini, { left: 12, top: 17, backgroundColor: colors.manaU, transform: [{ rotate: '-12deg' }] }]} />
      <View style={[styles.mini, { left: 20, top: 15, backgroundColor: colors.manaR }]} />
      <View style={[styles.mini, { left: 28, top: 17, backgroundColor: colors.manaG, transform: [{ rotate: '12deg' }] }]} />
    </View>
  );
}

const useStyles = makeStyles(({ colors, radius, space }) => ({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: space[3],
    paddingLeft: space[3],
    paddingRight: 14,
    borderRadius: radius.md,
    backgroundColor: colors.bgSurface,
  },
  thumb: { width: 54, height: 54, borderRadius: 10, overflow: 'hidden', backgroundColor: colors.bgRaised },
  mini: { position: 'absolute', width: 14, height: 20, borderRadius: 3 },
  title: { flex: 1 },
}));
