import { space } from '@podpal/tokens';
import type { ReactNode } from 'react';
import { View } from 'react-native';

import { makeStyles } from '@/theme';
import { Row, Text } from '@/ui';

/** The height these rows had before v2. */
const ROW_HEIGHT = space[12];

/** A settings-style row: optional leading element, title, a count, a chevron. New screens use `Row` from the kit. */
export function ListRow({
  title,
  leading,
  badge,
  onPress,
  disabled,
}: {
  title: string;
  leading?: ReactNode;
  badge?: number;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Row
      plain
      flush
      chevron
      minHeight={ROW_HEIGHT}
      title={title}
      leading={leading}
      trailing={badge ? <CountBadge count={badge} /> : null}
      accessibilityLabel={badge ? `${title}, ${badge}` : title}
      onPress={onPress}
      disabled={disabled}
    />
  );
}

/** A count on the accent, as the tab bar draws it. */
export function CountBadge({ count }: { count: number }) {
  const styles = useStyles();
  return (
    <View style={styles.badge}>
      <Text style={styles.count}>{count}</Text>
    </View>
  );
}

const useStyles = makeStyles(({ colors, radius, space, type }) => ({
  badge: {
    minWidth: space[5],
    height: space[5],
    paddingHorizontal: space[1],
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.full,
    backgroundColor: colors.accent,
  },
  count: { ...type.caption, fontFamily: type.title.fontFamily, color: colors.textInverse, fontVariant: ['tabular-nums'] },
}));
