import { statsMatrixTint, type StatsMatrix } from '@podpal/core';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import Svg, { Line } from 'react-native-svg';

import { makeStyles, useTheme } from '@/theme';
import { Avatar, Text } from '@/ui';

import { alpha } from './parts';

interface MatchupMatrixProps {
  matrix: StatsMatrix;
  /** The signed-in player. */
  playerId: string;
  /** Each player's photo, by id. */
  photos: ReadonlyMap<string, string | readonly string[] | null>;
  /** A cell was tapped: the row's player against the column's. */
  onOpen: (row: string, column: string) => void;
}

const HEAD = 36;
const GAP = 4;
const MIN_CELL = 34;
// The hatch: stripes 4 wide, 8 apart, leaning back
const STRIPE = 4;
const STEP = 8 * Math.SQRT2;

/** A player against themselves: hatched out. */
function Hatch({ size }: { size: number }) {
  const { colors } = useTheme();
  const lines = [];
  for (let at = -size; at < size; at += STEP) {
    lines.push(<Line key={at} x1={at} y1={0} x2={at + size} y2={size} stroke={colors.bgSurface} strokeWidth={STRIPE} />);
  }
  return (
    <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      {lines}
    </Svg>
  );
}

/** Every player against every other as win rates, row against column. A cell opens its pairing. */
export function MatchupMatrix({ matrix, playerId, photos, onOpen }: MatchupMatrixProps) {
  const styles = useStyles();
  const { colors, name: theme } = useTheme();
  const [width, setWidth] = useState(0);

  const count = matrix.players.length;
  // Square cells that fill the width; past the smallest a cell may be, the matrix scrolls sideways
  const cell = Math.max(MIN_CELL, (width - HEAD - GAP * count) / count);
  const face = (id: string, name: string) => <Avatar name={name} src={photos.get(id)} size="s" me={id === playerId} />;

  return (
    <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      {width > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} scrollEnabled={HEAD + (cell + GAP) * count > width + 1}>
          <View style={styles.grid}>
            <View style={styles.line}>
              <View style={styles.head} />
              {matrix.players.map((column) => (
                <View key={column.id} style={[styles.top, { width: cell }]}>
                  {face(column.id, column.name)}
                </View>
              ))}
            </View>
            {matrix.players.map((row) => (
              <View key={row.id} style={styles.line}>
                <View style={styles.head}>{face(row.id, row.name)}</View>
                {matrix.players.map((column) => {
                  if (column.id === row.id) {
                    return (
                      <View key={column.id} style={[styles.cell, { width: cell, height: cell }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                        <Hatch size={cell} />
                      </View>
                    );
                  }
                  const entry = matrix.cells[row.id][column.id];
                  const tint = statsMatrixTint(entry.percent, theme);
                  const ink = entry.percent == null ? colors.textTertiary : tint.inverse ? colors.textInverse : colors.textPrimary;
                  return (
                    <Pressable
                      key={column.id}
                      accessibilityRole="button"
                      accessibilityLabel={
                        entry.percent == null
                          ? `${row.name} against ${column.name}: ${entry.games} ${entry.games === 1 ? 'game' : 'games'} together`
                          : `${row.name} against ${column.name}: ${entry.percent}%`
                      }
                      onPress={() => onOpen(row.id, column.id)}
                      style={({ pressed }) => [
                        styles.cell,
                        styles.rate,
                        { width: cell, height: cell, backgroundColor: alpha(colors.accent, tint.strength) },
                        pressed && styles.pressed,
                      ]}
                    >
                      <Text style={[styles.figure, { color: ink }]}>{entry.percent ?? '–'}</Text>
                    </Pressable>
                  );
                })}
              </View>
            ))}
          </View>
        </ScrollView>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles(({ type }) => ({
  grid: { gap: GAP },
  line: { flexDirection: 'row', alignItems: 'center', gap: GAP },
  head: { width: HEAD, alignItems: 'center' },
  top: { alignItems: 'center' },
  cell: { borderRadius: 6, overflow: 'hidden' },
  rate: { alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.7 },
  figure: { fontFamily: type.statM.fontFamily, fontSize: 15, lineHeight: 18, fontVariant: ['tabular-nums', 'lining-nums'] },
}));
