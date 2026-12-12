import {
  SHAPE_RING,
  styleColourRing,
  styleIdentity,
  styleRead,
  styleShape,
  styleStandouts,
  styleStrategies,
  type PlayerStyle,
  type ShapeSpoke,
  type StyleStrategy,
} from '@podpal/core';
import { powerGetPlayerStyleOptions } from '@podpal/api-client/query';
import { manaKey } from '@podpal/tokens';
import { useQuery } from '@tanstack/react-query';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, G, Line, Path, Polygon, Text as SvgText } from 'react-native-svg';

import { makeStyles, useTheme, type ThemeColors } from '@/theme';
import { EmptyState, LoadFailed, Loading, Text } from '@/ui';

interface ProfileStyleProps {
  playerId: string;
  /** Their name, for the key on someone else's page */
  playerName?: string;
  /** The viewer, whose shape sits over theirs on someone else's page */
  viewerId?: string | null;
  style?: StyleProp<ViewStyle>;
}

/** How a player builds, from their listed decks: the read, their Shape against the pod, the traits furthest from
 *  it, and their decks' colours and strategies. On someone else's page the viewer's shape and numbers sit beside
 *  theirs. */
export function ProfileStyle({ playerId, playerName, viewerId, style }: ProfileStyleProps) {
  const styles = useStyles();
  const other = viewerId && viewerId !== playerId ? viewerId : null;
  const theirs = useQuery(powerGetPlayerStyleOptions({ path: { player_id: playerId } }));
  const mine = useQuery({ ...powerGetPlayerStyleOptions({ path: { player_id: other ?? '' } }), enabled: other != null });

  if (theirs.isPending) return <Loading />;
  if (theirs.isError || !theirs.data) return <LoadFailed style={style} onRetry={() => void theirs.refetch()} />;

  const data = theirs.data as PlayerStyle;
  const read = styleRead(data);
  if (!read) return <EmptyState icon="list" title="No listed decks" style={style} />;
  const viewer = (mine.data as PlayerStyle | undefined) ?? null;
  const spokes = styleShape(data, viewer);
  const comparing = spokes.some((spoke) => spoke.mine != null);

  return (
    <View style={style}>
      <Text variant="displayL" accessibilityRole="header">
        {read.title}
      </Text>
      {read.sub ? (
        <Text color="textSecondary" style={styles.sub}>
          {read.sub}
        </Text>
      ) : null}
      <Shape spokes={spokes} comparing={comparing} name={playerName} />
      <MostDifferent data={data} mine={viewer} />
      <Decks data={data} />
    </View>
  );
}

// The Shape's drawing: 350 wide, the radar's radius 92 about (175, 170), its labels 16 beyond the rim
const SIZE = 350;
const HEIGHT = 345;
const CX = 175;
const CY = 170;
const R = 92;

function spokeAngle(index: number, count: number) {
  return -Math.PI / 2 + (index * 2 * Math.PI) / count;
}

function outline(spokes: ShapeSpoke[], reach: (spoke: ShapeSpoke) => number) {
  return spokes
    .map((spoke, i) => {
      const a = spokeAngle(i, spokes.length);
      const r = reach(spoke) * R;
      return `${(CX + r * Math.cos(a)).toFixed(1)},${(CY + r * Math.sin(a)).toFixed(1)}`;
    })
    .join(' ');
}

// Labels long enough to wrap
const WRAP: Record<string, string[]> = {
  game_changers: ['Game', 'Changers'],
  combo_odds: ['Combo by', 'turn 6'],
  free_interaction: ['Free', 'interaction'],
  ramp: ['Cheap', 'ramp'],
};

function Shape({ spokes, comparing, name }: { spokes: ShapeSpoke[]; comparing: boolean; name?: string }) {
  const styles = useStyles();
  const { colors, type } = useTheme();
  const said = spokes.map((spoke) => (spoke.value ? `${spoke.label} ${spoke.value}` : spoke.label)).join(', ');
  return (
    <View style={styles.shape}>
      <Text variant="displayS" accessibilityRole="header">
        Shape
      </Text>
      {comparing ? (
        <View style={styles.key}>
          <View style={styles.keyItem}>
            <View style={[styles.swatch, { backgroundColor: colors.textPrimary }]} />
            <Text variant="label" color="textSecondary">
              {name ?? ''}
            </Text>
          </View>
          <View style={styles.keyItem}>
            <View style={[styles.swatch, { backgroundColor: colors.accent }]} />
            <Text variant="label" color="textSecondary">
              You
            </Text>
          </View>
        </View>
      ) : null}
      <View style={styles.radar} accessible accessibilityRole="image" accessibilityLabel={said}>
        <Svg width="100%" height="100%" viewBox={`0 0 ${SIZE} ${HEIGHT}`}>
          <Circle cx={CX} cy={CY} r={R} fill="none" stroke={colors.lineSubtle} />
          <Circle cx={CX} cy={CY} r={SHAPE_RING * R} fill={colors.bgSurface} stroke={colors.textTertiary} strokeWidth={1.5} strokeDasharray="4 4" />
          {spokes.map((spoke, i) => {
            const a = spokeAngle(i, spokes.length);
            return <Line key={spoke.key} x1={CX} y1={CY} x2={CX + R * Math.cos(a)} y2={CY + R * Math.sin(a)} stroke={colors.lineSubtle} />;
          })}
          {comparing ? (
            <>
              <Polygon
                points={outline(spokes, (s) => s.theirs)}
                fill={colors.textPrimary}
                fillOpacity={0.18}
                stroke={colors.textPrimary}
                strokeWidth={2}
                strokeLinejoin="round"
              />
              <Polygon points={outline(spokes, (s) => s.mine ?? SHAPE_RING)} fill="none" stroke={colors.accent} strokeWidth={2} strokeLinejoin="round" />
            </>
          ) : (
            <Polygon
              points={outline(spokes, (s) => s.theirs)}
              fill={colors.accent}
              fillOpacity={0.3}
              stroke={colors.accent}
              strokeWidth={2.5}
              strokeLinejoin="round"
            />
          )}
          <SvgText x={CX} y={CY + 4} textAnchor="middle" fontFamily={type.label.fontFamily} fontSize={11} fill={colors.textTertiary}>
            Pod
          </SvgText>
          {spokes.map((spoke, i) => {
            const a = spokeAngle(i, spokes.length);
            const x = CX + (R + 16) * Math.cos(a);
            const y = CY + (R + 16) * Math.sin(a);
            const anchor = Math.abs(Math.cos(a)) < 0.3 ? 'middle' : Math.cos(a) > 0 ? 'start' : 'end';
            const dy = y < CY - 20 ? -4 : y > CY + 20 ? 10 : 3;
            const words = WRAP[spoke.key] ?? [spoke.label];
            const ink = spoke.standout ? colors.textPrimary : colors.textSecondary;
            const face = spoke.standout ? type.title.fontFamily : type.label.fontFamily;
            return (
              <G key={spoke.key}>
                {words.map((word, j) => (
                  <SvgText key={word} x={x} y={y + dy + j * 13} textAnchor={anchor} fontFamily={face} fontSize={11} fill={ink}>
                    {word}
                  </SvgText>
                ))}
                {spoke.value ? (
                  <SvgText
                    x={x}
                    y={y + dy + words.length * 13 + 2}
                    textAnchor={anchor}
                    fontFamily={type.statM.fontFamily}
                    fontSize={12}
                    fill={ink}
                  >
                    {spoke.value}
                  </SvgText>
                ) : null}
              </G>
            );
          })}
        </Svg>
      </View>
    </View>
  );
}

function MostDifferent({ data, mine }: { data: PlayerStyle; mine: PlayerStyle | null }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const rows = styleStandouts(data, mine);
  if (rows.length === 0) return null;
  return (
    <View style={styles.section}>
      <Text variant="displayS" accessibilityRole="header">
        Most different
      </Text>
      <View style={styles.most}>
        {rows.map((row, i) => (
          <View
            key={row.key}
            style={[styles.mostRow, i > 0 && styles.mostRowNext]}
            accessible
            accessibilityLabel={`${row.words}: ${row.mine != null ? `${row.theirs}, you ${row.mine}` : row.theirs}, pod ${row.pod}`}
          >
            <View style={[styles.arrow, { backgroundColor: row.up ? colors.rarityMythic : colors.manaU }]}>
              <Svg width={10} height={10} viewBox="0 0 10 10">
                <Polygon points={row.up ? '5,2 9,8 1,8' : '1,2 9,2 5,8'} fill={colors.bgCanvas} />
              </Svg>
            </View>
            <Text variant="title" style={styles.mostWords}>
              {row.words}
            </Text>
            <View style={styles.mostFigures}>
              <View style={styles.mostNumbers}>
                {row.mine != null ? (
                  <Text variant="statS" color="accent">
                    {row.mine}
                  </Text>
                ) : null}
                <Text variant="statM">{row.theirs}</Text>
              </View>
              <Text variant="caption" color="textTertiary">
                pod {row.pod}
              </Text>
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

const STRATEGY_FILL: Record<StyleStrategy, keyof ThemeColors> = {
  combo: 'rarityMythic',
  control: 'manaU',
  creatures: 'manaG',
  big_mana: 'rarityRare',
  midrange: 'manaC',
};

const RING_R = 62;

function arc(start: number, end: number) {
  // A small gap between colours
  const whole = end - start >= 1;
  const a0 = -Math.PI / 2 + start * 2 * Math.PI + (whole ? 0 : 0.03);
  const a1 = -Math.PI / 2 + end * 2 * Math.PI - (whole ? 0.0001 : 0.03);
  const large = a1 - a0 > Math.PI ? 1 : 0;
  const point = (a: number) => `${(75 + RING_R * Math.cos(a)).toFixed(1)},${(75 + RING_R * Math.sin(a)).toFixed(1)}`;
  return `M${point(a0)} A${RING_R},${RING_R} 0 ${large} 1 ${point(a1)}`;
}

function Decks({ data }: { data: PlayerStyle }) {
  const styles = useStyles();
  const { colors, type } = useTheme();
  const ring = styleColourRing(data.decks);
  const identity = styleIdentity(data.decks);
  const strategies = styleStrategies(data.decks);
  const total = data.decks.length;
  return (
    <View style={styles.decksSection}>
      <View style={styles.head}>
        <Text variant="displayS" accessibilityRole="header">
          Decks
        </Text>
        <Text variant="label" color="textSecondary">
          {total} {total === 1 ? 'deck' : 'decks'}
        </Text>
      </View>
      <View style={styles.decks}>
        <View accessible accessibilityRole="image" accessibilityLabel={identity ? `${identity.name}, ${identity.count} of ${identity.of}` : undefined}>
          <Svg width={150} height={150} viewBox="0 0 150 150">
            {ring.map((part) => (
              <Path key={part.color} d={arc(part.start, part.end)} stroke={colors[manaKey[part.color as keyof typeof manaKey]]} strokeWidth={20} fill="none" />
            ))}
            {identity ? (
              <>
                <SvgText x={75} y={74} textAnchor="middle" fontFamily={type.title.fontFamily} fontSize={16} fill={colors.textPrimary}>
                  {identity.name}
                </SvgText>
                <SvgText x={75} y={91} textAnchor="middle" fontFamily={type.label.fontFamily} fontSize={12} fill={colors.textSecondary}>
                  {`${identity.count} of ${identity.of}`}
                </SvgText>
              </>
            ) : null}
          </Svg>
        </View>
        <View style={styles.legend}>
          {strategies.map((row) => (
            <View key={row.key} style={styles.legendRow}>
              <View style={[styles.legendSwatch, { backgroundColor: colors[STRATEGY_FILL[row.key]] }]} />
              <Text color="textSecondary" style={styles.legendLabel}>
                {row.label}
              </Text>
              <Text variant="statS">{row.count}</Text>
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

const useStyles = makeStyles(({ colors, radius, space }) => ({
  sub: { marginTop: 6 },
  shape: { marginTop: 26 },
  key: { flexDirection: 'row', gap: space[4], marginTop: 10 },
  keyItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  swatch: { width: 10, height: 10, borderRadius: 5 },
  radar: { width: '100%', maxWidth: SIZE, aspectRatio: SIZE / HEIGHT, alignSelf: 'center', marginTop: 10 },
  section: { marginTop: 22 },
  most: { marginTop: 12, paddingHorizontal: space[4], borderRadius: radius.md, backgroundColor: colors.bgSurface },
  mostRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14 },
  mostRowNext: { borderTopWidth: 1, borderTopColor: colors.lineSubtle },
  arrow: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  mostWords: { flex: 1 },
  mostFigures: { alignItems: 'flex-end', gap: 2 },
  mostNumbers: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  decksSection: { marginTop: 34 },
  head: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  decks: { flexDirection: 'row', alignItems: 'center', gap: space[5], marginTop: 12 },
  legend: { flex: 1, gap: 10 },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  legendSwatch: { width: 12, height: 12, borderRadius: 3 },
  legendLabel: { flex: 1 },
}));
