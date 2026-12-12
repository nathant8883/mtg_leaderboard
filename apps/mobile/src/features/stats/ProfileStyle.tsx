import {
  cardImageUrl,
  SHAPE_RING,
  STYLE_TYPES,
  styleColourRing,
  styleCommanders,
  styleSalt,
  styleSynergy,
  styleTypes,
  styleRead,
  styleShape,
  styleStandouts,
  styleStrategies,
  type PlayerStyle,
  type ShapeSpoke,
  type StyleStrategy,
  type StyleTypeKey,
} from '@podpal/core';
import { powerGetPlayerStyleOptions } from '@podpal/api-client/query';
import { manaKey } from '@podpal/tokens';
import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, G, Line, Path, Polygon, Text as SvgText } from 'react-native-svg';

import { makeStyles, useTheme, type ThemeColors } from '@/theme';
import { CardFace, elevationStyle, EmptyState, LoadFailed, Loading, Text } from '@/ui';

interface ProfileStyleProps {
  playerId: string;
  /** Their name, for the key on someone else's page */
  playerName?: string;
  /** The viewer, whose shape sits over theirs on someone else's page */
  viewerId?: string | null;
  /** Tapping the commanders under the read: to their decks */
  onCommanders?: () => void;
  style?: StyleProp<ViewStyle>;
}

/** How a player builds, from their listed decks: the read, their Shape against the pod, the traits furthest from
 *  it, and their decks' colours and strategies. On someone else's page the viewer's shape and numbers sit beside
 *  theirs. */
export function ProfileStyle({ playerId, playerName, viewerId, onCommanders, style }: ProfileStyleProps) {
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
      <Commanders data={data} comparing={other != null} onPress={onCommanders} />
      <Shape spokes={spokes} comparing={comparing} name={playerName} />
      <MostDifferent data={data} mine={viewer} />
      <InThe99 data={data} mine={viewer} name={playerName} />
      <Synergy data={data} mine={viewer} />
      <Salt data={data} mine={viewer} />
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

function Commanders({ data, comparing, onPress }: { data: PlayerStyle; comparing: boolean; onPress?: () => void }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { arts, more } = styleCommanders(data.decks);
  if (arts.length === 0) return null;
  const ring = comparing ? colors.textPrimary : colors.accent;
  const faces = (
    <>
      {arts.map((art, i) => (
        <View key={art.deckId} style={[styles.cmd, { borderColor: ring, zIndex: 20 - i }, i > 0 && styles.cmdNext]}>
          <Image source={art.url} style={styles.cmdArt} contentFit="cover" contentPosition={{ top: '25%' }} />
        </View>
      ))}
      {more > 0 ? (
        <Text variant="statS" color="textSecondary" style={styles.cmdMore}>
          +{more}
        </Text>
      ) : null}
    </>
  );
  return onPress ? (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel="Decks" style={styles.cmds}>
      {faces}
    </Pressable>
  ) : (
    <View style={styles.cmds} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {faces}
    </View>
  );
}

const TYPE_FILL: Record<StyleTypeKey, keyof ThemeColors> = {
  lands: 'manaB',
  creatures: 'manaG',
  spells: 'manaU',
  artifacts: 'manaC',
  enchantments: 'manaW',
  planeswalkers: 'rarityMythic',
};

function Waffle({ cells, cell }: { cells: StyleTypeKey[]; cell: number }) {
  const { colors } = useTheme();
  const gap = 2;
  return (
    <View style={{ width: cell * 11 + gap * 10, flexDirection: 'row', flexWrap: 'wrap', gap }}>
      {cells.map((key, i) => (
        <View key={i} style={{ width: cell, height: cell, borderRadius: cell > 13 ? 3 : 2, backgroundColor: colors[TYPE_FILL[key]] }} />
      ))}
    </View>
  );
}

function Key({ name }: { name?: string }) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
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
  );
}

function InThe99({ data, mine, name }: { data: PlayerStyle; mine: PlayerStyle | null; name?: string }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const types = styleTypes(data, mine);
  if (!types || types.theirs.length === 0) return null;
  const comparing = types.mine != null;
  const said = types.rows.map((row) => `${row.label} ${row.theirs}${row.mine ? `, you ${row.mine}` : ''}, pod ${row.pod}`).join('; ');
  const rows = (
    <View style={styles.types}>
      {types.rows.map((row) => (
        <View key={row.key} style={styles.typeRow}>
          <View style={[styles.typeSwatch, { backgroundColor: colors[TYPE_FILL[row.key]] }]} />
          <Text variant={comparing ? 'label' : 'caption'} color="textSecondary" style={styles.typeLabel} numberOfLines={1}>
            {STYLE_TYPES.find((t) => t.key === row.key)!.label}
          </Text>
          <Text variant="statS" style={styles.typeFigure}>
            {row.theirs}
          </Text>
          {comparing ? (
            <>
              <Text variant="statS" color="accent" style={styles.typeFigure}>
                {row.mine}
              </Text>
              <Text variant="caption" color="textTertiary" style={styles.typePod}>
                pod {row.pod}
              </Text>
            </>
          ) : (
            <Text variant="statS" style={[styles.typeFigure, { fontSize: 13, color: row.up ? colors.rarityMythic : colors.manaU }]}>
              {row.difference ?? ''}
            </Text>
          )}
        </View>
      ))}
    </View>
  );
  return (
    <View style={styles.later} accessible accessibilityLabel={`In the 99: ${said}`}>
      <Text variant="displayS" accessibilityRole="header">
        In the 99
      </Text>
      {comparing ? (
        <>
          <Key name={name} />
          <View style={styles.waffles}>
            <View style={[styles.waffleTop, { borderTopColor: colors.textPrimary }]}>
              <Waffle cells={types.theirs} cell={13} />
            </View>
            <View style={[styles.waffleTop, { borderTopColor: colors.accent }]}>
              <Waffle cells={types.mine!} cell={13} />
            </View>
          </View>
          <View style={styles.typesBelow}>{rows}</View>
        </>
      ) : (
        <View style={styles.ninetyNine}>
          <Waffle cells={types.theirs} cell={14} />
          {rows}
        </View>
      )}
    </View>
  );
}

// The Synergy dial: 350 by 200, centred at (175, 168), the track 102 out
const DIAL = { w: 350, h: 200, cx: 175, cy: 168, r: 128 };
function dialPoint(value: number, radius: number) {
  const a = Math.PI * (1 - value);
  return { x: DIAL.cx + radius * Math.cos(a), y: DIAL.cy - radius * Math.sin(a) };
}
function dialArc(radius: number) {
  const a = dialPoint(0, radius);
  const b = dialPoint(1, radius);
  return `M${a.x.toFixed(1)},${a.y.toFixed(1)} A${radius},${radius} 0 0 1 ${b.x.toFixed(1)},${b.y.toFixed(1)}`;
}
function Synergy({ data, mine }: { data: PlayerStyle; mine: PlayerStyle | null }) {
  const styles = useStyles();
  const { colors, type, name: themeName } = useTheme();
  const dial = styleSynergy(data, mine);
  if (!dial) return null;
  const comparing = dial.mine != null;
  const track = DIAL.r - 26;
  const needle = (value: number, color: string, width: number) => {
    const end = dialPoint(value, DIAL.r - 44);
    return <Line x1={DIAL.cx} y1={DIAL.cy} x2={end.x} y2={end.y} stroke={color} strokeWidth={width} strokeLinecap="round" />;
  };
  const podAt = dialPoint(dial.pod, track);
  const left = dialPoint(0, track);
  const right = dialPoint(1, track);
  const ring = comparing ? colors.textPrimary : colors.accent;
  return (
    <View style={styles.later}>
      <Text variant="displayS" accessibilityRole="header">
        Synergy
      </Text>
      <View style={styles.dial} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Svg width="100%" height="100%" viewBox={`0 0 ${DIAL.w} ${DIAL.h}`} style={styles.fill}>
          <Path d={dialArc(track)} stroke={colors.bgRaised} strokeWidth={14} strokeLinecap="round" fill="none" />
          {Array.from({ length: 9 }, (_, i) => {
            const a = dialPoint((i + 1) / 10, DIAL.r - 36);
            const b = dialPoint((i + 1) / 10, DIAL.r - 16);
            return <Line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={colors.bgCanvas} strokeWidth={2} />;
          })}
          {dial.mineDecks.map((value, i) => {
            const at = dialPoint(value, track);
            return <Circle key={i} cx={at.x} cy={at.y} r={4} fill={colors.accent} />;
          })}
          <Circle cx={podAt.x} cy={podAt.y} r={9} fill={colors.bgCanvas} stroke={colors.textTertiary} strokeWidth={2.5} />
          {comparing ? needle(dial.mine!, colors.accent, 3) : null}
          {needle(dial.theirs, ring, 4)}
          <Circle cx={DIAL.cx} cy={DIAL.cy} r={7} fill={ring} />
          <SvgText x={left.x} y={DIAL.cy + 22} textAnchor="middle" fontFamily={type.title.fontFamily} fontSize={11} fill={colors.textTertiary}>
            Goodstuff
          </SvgText>
          <SvgText x={right.x} y={DIAL.cy + 22} textAnchor="middle" fontFamily={type.title.fontFamily} fontSize={11} fill={colors.textTertiary}>
            On-theme
          </SvgText>
        </Svg>
        {dial.decks.map((deck, i) => {
          const at = dialPoint(deck.place, DIAL.r + (i % 2 === 0 ? 8 : 32));
          return (
            <View
              key={deck.deckId}
              style={[
                styles.dialDeck,
                elevationStyle(themeName, 1),
                { left: `${(at.x / DIAL.w) * 100}%`, top: `${(at.y / DIAL.h) * 100}%`, borderColor: ring },
              ]}
            >
              {deck.art ? <Image source={deck.art} style={styles.cmdArt} contentFit="cover" contentPosition={{ top: '25%' }} /> : null}
            </View>
          );
        })}
      </View>
    </View>
  );
}

const SALT_FILL = { friendly: 'manaG', mild: 'rarityRare', salty: 'rarityMythic' } as const satisfies Record<string, keyof ThemeColors>;

function Salt({ data, mine }: { data: PlayerStyle; mine: PlayerStyle | null }) {
  const styles = useStyles();
  const { colors, name: themeName } = useTheme();
  const salt = styleSalt(data, mine);
  if (!salt) return null;
  const comparing = salt.mine != null;
  const at = (place: number) => `${place * 100}%` as const;
  const card = salt.saltiest ? cardImageUrl(salt.saltiest) : null;
  return (
    <View style={styles.later}>
      <Text variant="displayS" accessibilityRole="header">
        Salt
      </Text>
      <View style={[styles.salt, elevationStyle(themeName, 1)]}>
        <View style={styles.saltTop}>
          <View accessible accessibilityLabel={`Salt ${salt.theirs.label}${comparing ? `, you ${salt.mine!.label}` : ''}`}>
            <Text variant="life" style={styles.saltBig}>
              {salt.theirs.label}
            </Text>
            {comparing ? (
              <Text variant="statS" color="accent" style={styles.saltMine}>
                {salt.mine!.label}
              </Text>
            ) : null}
          </View>
          {salt.saltiest ? (
            <View style={styles.saltCard}>
              <View style={styles.saltWords}>
                <Text variant="title" style={styles.saltName} numberOfLines={2} align="right">
                  {salt.saltiest.name}
                </Text>
                <Text variant="caption" color="textSecondary" align="right">
                  {salt.saltiest.decks} of {salt.saltiest.of} decks
                </Text>
              </View>
              <CardFace src={card} name={salt.saltiest.name} width={58} style={styles.saltFace} />
            </View>
          ) : null}
        </View>
        <View style={styles.strip} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {salt.bands.map((band, i) => (
            <View
              key={band.tier}
              style={[
                styles.band,
                { left: at(band.start), width: at(band.end - band.start), backgroundColor: colors[SALT_FILL[band.tier]] },
                i > 0 && { borderLeftWidth: 2, borderLeftColor: colors.bgSurface },
                i === 0 && styles.bandFirst,
                i === salt.bands.length - 1 && styles.bandLast,
              ]}
            />
          ))}
          {salt.pod.map((place, i) => (
            <View key={`p${i}`} style={[styles.tickPod, { left: at(place), backgroundColor: colors.textTertiary }]} />
          ))}
          {salt.their.map((deck) => {
            const ring = comparing ? colors.textPrimary : colors.accent;
            return (
              <View key={deck.deckId} style={[styles.saltDeck, deck.above ? styles.saltDeckAbove : styles.saltDeckBelow, { left: at(deck.place) }]}>
                <View style={[styles.saltDeckArt, { borderColor: ring }]}>
                  {deck.art ? <Image source={deck.art} style={styles.cmdArt} contentFit="cover" contentPosition={{ top: '25%' }} /> : null}
                </View>
                <View style={[styles.saltStem, { backgroundColor: ring }]} />
              </View>
            );
          })}
          {salt.mineLists.map((place, i) => (
            <View key={`m${i}`} style={[styles.tickMine, { left: at(place), backgroundColor: colors.accent }]} />
          ))}
        </View>
        <View style={styles.saltEnds} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {salt.bands.map((band) => (
            <Text key={band.tier} variant="caption" color="textTertiary" align="center" style={{ width: at(band.end - band.start) }}>
              {band.label}
            </Text>
          ))}
        </View>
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

const COLOUR_NAMES: Record<string, string> = { W: 'White', U: 'Blue', B: 'Black', R: 'Red', G: 'Green' };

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
  const { colors } = useTheme();
  const ring = styleColourRing(data.decks);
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
        <View accessible accessibilityRole="image" accessibilityLabel={ring.map((part) => `${COLOUR_NAMES[part.color]} ${part.count}`).join(', ')}>
          <Svg width={150} height={150} viewBox="0 0 150 150">
            {ring.map((part) => (
              <Path key={part.color} d={arc(part.start, part.end)} stroke={colors[manaKey[part.color as keyof typeof manaKey]]} strokeWidth={20} fill="none" />
            ))}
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
  cmds: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', marginTop: 14, paddingLeft: 3 },
  cmd: { width: 38, height: 38, borderRadius: 19, borderWidth: 1.5, padding: 2, backgroundColor: colors.bgCanvas },
  cmdNext: { marginLeft: -9 },
  cmdArt: { flex: 1, borderRadius: 999, backgroundColor: colors.bgRaised },
  cmdMore: { marginLeft: 10 },
  later: { marginTop: 34 },
  waffles: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 12 },
  waffleTop: { paddingTop: 8, borderTopWidth: 3 },
  ninetyNine: { flexDirection: 'row', alignItems: 'center', gap: 18, marginTop: 14 },
  types: { flex: 1, gap: 10 },
  typesBelow: { marginTop: 18 },
  typeRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  typeSwatch: { width: 10, height: 10, borderRadius: 3 },
  typeLabel: { flex: 1 },
  typeFigure: { minWidth: 34, textAlign: 'right' },
  typePod: { minWidth: 64, textAlign: 'right' },
  dial: { width: '100%', maxWidth: 350, aspectRatio: 350 / 200, alignSelf: 'center', marginTop: 12 },
  fill: { position: 'absolute', left: 0, top: 0 },
  dialDeck: { position: 'absolute', width: 28, height: 28, marginLeft: -14, marginTop: -14, borderRadius: 14, borderWidth: 2, overflow: 'hidden' },
  salt: { marginTop: 12, padding: space[4], borderRadius: radius.sm, backgroundColor: colors.bgSurface },
  saltTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 14 },
  saltBig: { fontSize: 40, lineHeight: 42, letterSpacing: 0 },
  saltMine: { marginTop: 8, fontSize: 17 },
  saltCard: { flexDirection: 'row', alignItems: 'center', gap: 10, flexShrink: 1 },
  saltWords: { flexShrink: 1, alignItems: 'flex-end', gap: 4 },
  saltName: { fontSize: 14, lineHeight: 17 },
  saltFace: { transform: [{ rotate: '4deg' }] },
  strip: { height: 76, marginTop: 14 },
  band: { position: 'absolute', top: 36, height: 4 },
  bandFirst: { borderTopLeftRadius: 2, borderBottomLeftRadius: 2 },
  bandLast: { borderTopRightRadius: 2, borderBottomRightRadius: 2 },
  tickPod: { position: 'absolute', top: 32, width: 3, height: 12, marginLeft: -1.5, borderRadius: 2, opacity: 0.5 },
  saltDeck: { position: 'absolute', width: 28, marginLeft: -14, alignItems: 'center' },
  saltDeckAbove: { top: 0 },
  saltDeckBelow: { top: 40, flexDirection: 'column-reverse' },
  saltDeckArt: { width: 28, height: 28, borderRadius: 14, borderWidth: 2, overflow: 'hidden', backgroundColor: colors.bgRaised },
  saltStem: { width: 2, height: 8 },
  tickMine: { position: 'absolute', top: 35, width: 6, height: 6, marginLeft: -3, borderRadius: 3 },
  saltEnds: { flexDirection: 'row', marginTop: 4 },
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
