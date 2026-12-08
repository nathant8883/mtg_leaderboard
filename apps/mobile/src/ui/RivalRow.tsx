import { View } from 'react-native';

import { makeStyles } from '@/theme';
import { Avatar } from '@/ui/Avatar';
import { WinLossBar } from '@/ui/Bars';
import type { PressTarget } from '@/ui/internal/Press';
import { Row } from '@/ui/Rows';
import { Text } from '@/ui/Text';

export interface RivalRowProps extends PressTarget {
  /** The other player. */
  name: string;
  /** Their photos, in the order to try them; initials stand in without one. */
  src?: string | readonly string[] | null;
  /** Your wins in the games you played together. */
  mine: number;
  /** Their wins in those games. */
  theirs: number;
  /** Games you played together. */
  games: number;
}

/**
 * You against one other player, as a row of a `Group`: their face and name, a bar of your wins
 * (accent) against theirs, the record and the games together. You are the same on every row, so
 * only they are drawn.
 */
export function RivalRow({ name, src, mine, theirs, games, ...target }: RivalRowProps) {
  const styles = useStyles();
  const together = games === 1 ? '1 game' : `${games} games`;
  return (
    <Row
      {...target}
      accessibilityLabel={`${name}: you ${mine}, ${name} ${theirs}, ${together}`}
      leading={<Avatar name={name} src={src} />}
      trailing={
        <View style={styles.record}>
          <Text variant="statM" tabular>
            {mine}–{theirs}
          </Text>
          <Text variant="caption" color="textTertiary">
            {together}
          </Text>
        </View>
      }
    >
      <View style={styles.body}>
        <Text variant="title" numberOfLines={1}>
          {name}
        </Text>
        <WinLossBar wins={mine} losses={theirs} style={styles.bar} />
      </View>
    </Row>
  );
}

const useStyles = makeStyles(({ space }) => ({
  body: { flex: 1, minWidth: 0 },
  bar: { marginTop: space[2] },
  record: { alignItems: 'flex-end', gap: space[1] },
}));
