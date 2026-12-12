import {
  powerLeft,
  powerText,
  styleColours,
  styleConstruction,
  styleIdentity,
  styleLines,
  stylePower,
  styleRead,
  styleStrategies,
  type PlayerStyle,
  type StyleConstructionRow,
  type StyleLine,
  type StyleStrategy,
} from '@podpal/core';
import { powerGetPlayerStyleOptions } from '@podpal/api-client/query';
import { manaKey } from '@podpal/tokens';
import { useQuery } from '@tanstack/react-query';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { makeStyles, useTheme, type ThemeColors } from '@/theme';
import { BracketBand, EmptyState, LoadFailed, Loading, ManaPips, ManaSymbol, Text } from '@/ui';

interface ProfileStyleProps {
  playerId: string;
  /** Their name, for the key on someone else's page */
  playerName?: string;
  /** The viewer, whose dot sits beside theirs on someone else's page */
  viewerId?: string | null;
  style?: StyleProp<ViewStyle>;
}

const STRATEGY_FILL: Record<StyleStrategy, keyof ThemeColors> = {
  combo: 'rarityMythic',
  control: 'manaU',
  creatures: 'manaG',
  big_mana: 'rarityRare',
  midrange: 'textTertiary',
};

/** How a player builds, from their listed decks: the read, Speed and Interaction against the pod, their strategies
 *  and their colours. On someone else's page the viewer's dot sits on the same lines. */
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
  const lines = styleLines(data, (mine.data as PlayerStyle | undefined) ?? null);
  const comparing = lines.some((line) => line.mine != null);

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

      <View style={styles.key}>
        {comparing ? <KeyItem pin="them" label={playerName ?? ''} /> : null}
        <KeyItem pin="me" label="You" />
        <KeyItem pin="pod" label="Pod" />
      </View>
      {lines.map((line) => (
        <LineRow key={line.key} line={line} you={comparing ? line.mine : line.theirs} them={comparing ? line.theirs : null} name={playerName} />
      ))}

      <Power data={data} mine={(mine.data as PlayerStyle | undefined) ?? null} name={playerName} />
      <Construction data={data} mine={(mine.data as PlayerStyle | undefined) ?? null} name={playerName} />
      <Strategies data={data} />
      <Colours data={data} />
    </View>
  );
}

function Pin({ kind, size, left, height = 22 }: { kind: 'me' | 'them' | 'pod'; size: number; left?: number; height?: number }) {
  const styles = useStyles();
  return (
    <View
      style={[
        styles.pin,
        kind === 'me' ? styles.pinMe : kind === 'them' ? styles.pinThem : styles.pinPod,
        { width: size, height: size, borderRadius: size / 2 },
        left != null && { position: 'absolute', left: `${left * 100}%`, top: (height - size) / 2, marginLeft: -size / 2 },
      ]}
    />
  );
}

function KeyItem({ pin, label }: { pin: 'me' | 'them' | 'pod'; label: string }) {
  const styles = useStyles();
  return (
    <View style={styles.keyItem}>
      <Pin kind={pin} size={12} />
      <Text variant="label" color="textSecondary">
        {label}
      </Text>
    </View>
  );
}

function LineRow({ line, you, them, name }: { line: StyleLine; you: number | null; them: number | null; name?: string }) {
  const styles = useStyles();
  const label = [
    them != null ? `${name ?? 'Them'} ${Math.round(them * 100)}` : null,
    you != null ? `You ${Math.round(you * 100)}` : null,
    `Pod ${Math.round(line.pod * 100)}`,
  ]
    .filter(Boolean)
    .join(', ');
  return (
    <View style={styles.line}>
      <Text variant="title">{line.label}</Text>
      <View style={styles.track} accessible accessibilityRole="image" accessibilityLabel={`${line.label}, ${line.low} to ${line.high}: ${label}`}>
        <View style={styles.rail} />
        {them == null && you != null ? <View style={[styles.rail, styles.fill, { right: undefined, width: `${you * 100}%` }]} /> : null}
        <Pin kind="pod" size={14} left={line.pod} />
        {you != null ? <Pin kind="me" size={20} left={you} /> : null}
        {them != null ? <Pin kind="them" size={20} left={them} /> : null}
      </View>
      <View style={styles.ends}>
        <Text variant="caption" color="textTertiary">
          {line.low}
        </Text>
        <Text variant="caption" color="textTertiary">
          {line.high}
        </Text>
      </View>
    </View>
  );
}

function Power({ data, mine, name }: { data: PlayerStyle; mine: PlayerStyle | null; name?: string }) {
  const styles = useStyles();
  const power = stylePower(data, mine);
  if (!power) return null;
  const comparing = power.mine != null;
  const figures = [
    { key: 'theirs', value: power.theirs, label: comparing ? (name ?? 'Them') : 'Deck list', color: 'textPrimary' as const },
    ...(comparing ? [{ key: 'mine', value: power.mine!, label: 'You', color: 'accent' as const }] : []),
    { key: 'pod', value: power.pod, label: 'Pod', color: 'textTertiary' as const },
  ];
  return (
    <View style={styles.section}>
      <Text variant="displayS" accessibilityRole="header">
        Power
      </Text>
      <View style={styles.figs}>
        {figures.map((figure, i) => (
          <View key={figure.key} style={[styles.fig, i > 0 && styles.figNext]}>
            <Text variant="statL" color={figure.color}>
              {powerText(figure.value)}
            </Text>
            <Text variant="label" color="textSecondary">
              {figure.label}
            </Text>
          </View>
        ))}
      </View>
      <BracketBand style={styles.band}>
        <View style={styles.onBand}>
          <View
            style={[
              styles.range,
              comparing && styles.rangeThem,
              { left: `${powerLeft(power.low)}%`, width: `${Math.max(1, powerLeft(power.high) - powerLeft(power.low))}%` },
            ]}
          />
          <Pin kind="pod" size={14} left={powerLeft(power.pod) / 100} />
          {comparing ? <Pin kind="me" size={20} left={powerLeft(power.mine!) / 100} /> : null}
          <Pin kind={comparing ? 'them' : 'me'} size={20} left={powerLeft(power.theirs) / 100} />
        </View>
      </BracketBand>
    </View>
  );
}

function Construction({ data, mine, name }: { data: PlayerStyle; mine: PlayerStyle | null; name?: string }) {
  const styles = useStyles();
  const rows = styleConstruction(data, mine);
  if (rows.length === 0) return null;
  return (
    <View style={styles.section}>
      <Text variant="displayS" accessibilityRole="header">
        Construction
      </Text>
      <View style={styles.build}>
        {rows.map((row, i) => (
          <ConstructionRow key={row.key} row={row} name={name} first={i === 0} />
        ))}
      </View>
    </View>
  );
}

function ConstructionRow({ row, name, first }: { row: StyleConstructionRow; name?: string; first: boolean }) {
  const styles = useStyles();
  const comparing = row.mine != null;
  const said = [comparing ? `${name ?? 'Them'} ${row.theirs}` : row.theirs, comparing ? `you ${row.mine}` : null, `pod ${row.pod}`].filter(Boolean).join(', ');
  return (
    <View style={[styles.buildRow, !first && styles.buildRowNext, row.dim && styles.dim]} accessible accessibilityLabel={`${row.label}: ${said}`}>
      <View style={styles.buildLine}>
        <Text color="textSecondary" style={styles.buildLabel} numberOfLines={1}>
          {row.label}
        </Text>
        <Text variant="statS" style={styles.buildValue}>
          {row.theirs}
        </Text>
        {comparing ? (
          <Text variant="statS" color="accent" style={styles.buildValue}>
            {row.mine}
          </Text>
        ) : null}
        <Text variant="caption" color="textTertiary" style={styles.buildPod}>
          pod {row.pod}
        </Text>
      </View>
      <View style={styles.buildTrack}>
        <View style={styles.buildRail} />
        <Pin kind="pod" size={10} left={row.podPlace} height={16} />
        {comparing ? <Pin kind="me" size={12} left={row.minePlace!} height={16} /> : null}
        <Pin kind={comparing ? 'them' : 'me'} size={12} left={row.theirsPlace} height={16} />
      </View>
    </View>
  );
}

function Strategies({ data }: { data: PlayerStyle }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const rows = styleStrategies(data.decks);
  const total = data.decks.length;
  return (
    <View style={styles.section}>
      <View style={styles.head}>
        <Text variant="displayS" accessibilityRole="header">
          Strategy
        </Text>
        <Text variant="label" color="textSecondary">
          {total} {total === 1 ? 'deck' : 'decks'}
        </Text>
      </View>
      <View style={styles.mix} accessible accessibilityRole="image" accessibilityLabel={rows.map((row) => `${row.label} ${row.count}`).join(', ')}>
        {rows.map((row) => (
          <View key={row.key} style={[styles.mixPart, { flex: row.count, backgroundColor: colors[STRATEGY_FILL[row.key]] }]}>
            {row.count / total >= 0.2 ? (
              <Text variant="label" color="textInverse" numberOfLines={1} style={styles.mixLabel}>
                {row.label}
              </Text>
            ) : null}
          </View>
        ))}
      </View>
      <View style={styles.legend}>
        {rows.map((row) => (
          <View key={row.key} style={styles.legendItem}>
            <View style={[styles.swatch, { backgroundColor: colors[STRATEGY_FILL[row.key]] }]} />
            <Text color="textSecondary" style={styles.legendLabel} numberOfLines={1}>
              {row.label}
            </Text>
            <Text variant="statS">{row.count}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function Colours({ data }: { data: PlayerStyle }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const counts = styleColours(data.decks);
  const total = data.decks.length;
  const identity = styleIdentity(data.decks);
  return (
    <View style={styles.section}>
      <Text variant="displayS" accessibilityRole="header">
        Colours
      </Text>
      <View style={styles.cols}>
        {counts.map(({ color, count }) => (
          <View key={color} style={styles.col}>
            <Text variant="caption" color="textSecondary">
              {count}
            </Text>
            <View style={[styles.bar, { height: Math.max(4, (count / total) * 72), backgroundColor: colors[manaKey[color as keyof typeof manaKey]] }]} />
            <ManaSymbol color={color as 'W' | 'U' | 'B' | 'R' | 'G'} size={22} />
          </View>
        ))}
      </View>
      {identity ? (
        <View style={styles.identity}>
          {identity.colors.length > 0 ? <ManaPips colors={identity.colors.join('')} size={20} /> : null}
          <Text variant="title">{identity.name}</Text>
          <Text variant="label" color="textSecondary" style={styles.identityCount}>
            {identity.count} of {identity.of} decks
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles(({ colors, radius, space }) => ({
  sub: { marginTop: 6 },
  key: { flexDirection: 'row', gap: space[4], marginTop: 22 },
  keyItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  line: { marginTop: 18 },
  track: { height: 22, marginTop: 6, justifyContent: 'center' },
  rail: { position: 'absolute', left: 0, right: 0, top: 9.5, height: 3, borderRadius: 2, backgroundColor: colors.lineSubtle },
  fill: { backgroundColor: colors.accent, opacity: 0.55 },
  pin: {},
  pinMe: { backgroundColor: colors.accent },
  pinThem: { backgroundColor: colors.textPrimary },
  pinPod: { borderWidth: 2, borderColor: colors.textTertiary, backgroundColor: colors.bgCanvas },
  ends: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 2 },
  section: { marginTop: 30 },
  figs: { flexDirection: 'row', marginTop: 14 },
  fig: { flex: 1, gap: 4 },
  figNext: { paddingLeft: space[4], borderLeftWidth: 1, borderLeftColor: colors.lineSubtle },
  band: { marginTop: space[5] },
  onBand: { height: 22, marginBottom: 6 },
  range: { position: 'absolute', top: 7, height: 8, borderRadius: 4, backgroundColor: colors.accent, opacity: 0.45 },
  rangeThem: { backgroundColor: colors.textTertiary },
  build: { marginTop: 14, paddingVertical: 4, paddingHorizontal: space[4], borderRadius: radius.md, backgroundColor: colors.bgSurface },
  buildRow: { paddingTop: 12, paddingBottom: 10 },
  buildRowNext: { borderTopWidth: 1, borderTopColor: colors.lineSubtle },
  dim: { opacity: 0.45 },
  buildLine: { flexDirection: 'row', alignItems: 'baseline', gap: 10 },
  buildLabel: { flex: 1 },
  buildValue: { fontSize: 17 },
  buildPod: { minWidth: 58, textAlign: 'right' },
  buildTrack: { height: 16, marginTop: 6 },
  buildRail: { position: 'absolute', left: 0, right: 0, top: 7.5, height: 1, backgroundColor: colors.lineStrong },
  head: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  mix: { flexDirection: 'row', gap: 3, height: 30, marginTop: 14, borderRadius: radius.xs, overflow: 'hidden' },
  mixPart: { minWidth: 6, justifyContent: 'center', paddingHorizontal: 8, overflow: 'hidden' },
  mixLabel: { fontWeight: '600' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 10, columnGap: space[6], marginTop: 14 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 8, width: '45%' },
  swatch: { width: 10, height: 10, borderRadius: 3 },
  legendLabel: { flex: 1 },
  cols: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, marginTop: 18 },
  col: { flex: 1, alignItems: 'center', gap: 6 },
  bar: { alignSelf: 'stretch', borderRadius: 4 },
  identity: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    marginTop: space[4],
    paddingVertical: 14,
    paddingHorizontal: space[4],
    borderRadius: radius.md,
    backgroundColor: colors.bgSurface,
  },
  identityCount: { marginLeft: 'auto' },
}));
