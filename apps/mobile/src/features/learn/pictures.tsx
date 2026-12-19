/**
 * How PodPal works' six pictures, drawn in theme colours from kit pieces (Milo's, 2026-12-19). Each
 * is laid out on a frame 400 high and as wide as the panel (`LearnFrame` scales it down on a short
 * phone). Seats and standings carry commander art, never a name. Panel 3 is a sketch of the
 * table, not the live game's own look, so nothing here comes from the tracker.
 */
import { LEARN_TRACK_CALLS, type LearnPanelKey } from '@podpal/core';
import { useState, type ReactNode } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';

import { learnArt } from '@/features/learn/learnLogic';
import { makeStyles, useTheme } from '@/theme';
import { Art, ArtThumb, BracketBand, elevationStyle, Icon, Knot, Ring, Text } from '@/ui';

/** The design's frame: every picture is drawn for this height. */
export const LEARN_FRAME_H = 400;

/** The panel's raised frame. It takes the room it is given, up to 400 high, and scales its picture to fit. */
export function LearnFrame({ children }: { children: ReactNode }) {
  const styles = useStyles();
  const { name } = useTheme();
  const [box, setBox] = useState<{ width: number; height: number } | null>(null);
  const onLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setBox((was) => (was && was.width === width && was.height === height ? was : { width, height }));
  };
  const scale = box ? Math.min(1, box.height / LEARN_FRAME_H) : 1;
  return (
    <View style={[styles.frame, elevationStyle(name, 1)]} onLayout={onLayout}>
      {box ? (
        <View style={[styles.inner, { width: box.width / scale, transform: [{ scale }] }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {children}
        </View>
      ) : null}
    </View>
  );
}

/** The picture for a panel. `art` is commander art to borrow for seats and standings. */
export function LearnPicture({ panel, art }: { panel: LearnPanelKey; art: readonly string[] }) {
  switch (panel) {
    case 'pod':
      return <PodPicture art={art} />;
    case 'start':
      return <StartPicture />;
    case 'track':
      return <TrackPicture />;
    case 'stats':
      return <StatsPicture art={art} />;
    case 'power':
      return <PowerPicture />;
    case 'events':
      return <EventsPicture art={art} />;
  }
}

// 1. Your pod: four seats round the knot, the near one yours, ringed in the accent

const TABLE = 220;
const SEAT = 76;
const SEAT_GAP = 3;
/** Where each seat sits on the table's edge, from its top left; the first is yours */
const SEATS = [
  [TABLE / 2, 0],
  [TABLE, TABLE / 2],
  [TABLE / 2, TABLE],
  [0, TABLE / 2],
] as const;

function PodPicture({ art }: { art: readonly string[] }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const faces = learnArt(art, SEATS.length);
  return (
    <View style={styles.table}>
      <Ring color={colors.lineSubtle} radius={TABLE / 2} />
      <Knot size={80} />
      {SEATS.map(([x, y], index) => {
        const mine = index === 0;
        const ring = mine ? 2.5 : 2;
        const outer = SEAT + 2 * (SEAT_GAP + ring);
        return (
          <View
            key={index}
            style={[styles.seat, { left: x - outer / 2, top: y - outer / 2, width: outer, height: outer, borderWidth: ring, borderColor: mine ? colors.accent : colors.lineStrong }]}
          >
            <Art src={faces[index]} position={{ top: '22%', left: '50%' }} style={styles.seatArt} />
          </View>
        );
      })}
    </View>
  );
}

// 2. Start a game: New game's first choices over the tab bar, the disc ringed and tapped

const PLAYERS = [2, 3, 4, 5, 6];
const LIFE = [20, 30, 40];
const HAND = [-26, 0, 26];

function StartPicture() {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <>
      <View style={styles.newGame}>
        <Text style={styles.choiceLabel}>Players</Text>
        <View style={[styles.choices, styles.choicesGap]}>
          {PLAYERS.map((count) => (
            <Choice key={count} on={count === 4}>
              {count}
            </Choice>
          ))}
        </View>
        <Text style={styles.choiceLabel}>Life</Text>
        <View style={styles.choices}>
          {LIFE.map((life) => (
            <Choice key={life} on={life === 40}>
              {life}
            </Choice>
          ))}
        </View>
      </View>
      <View style={styles.miniBar}>
        <Icon name="globe" color={colors.textTertiary} />
        <View style={styles.discHalo}>
          <View style={styles.discHaloInner}>
            <View style={styles.discGap}>
              <View style={styles.disc}>
                <Svg width={38} height={38} viewBox="0 0 32 32">
                  {HAND.map((angle) => (
                    <Rect
                      key={angle}
                      x={-5.6}
                      y={-23}
                      width={11.2}
                      height={15.5}
                      rx={1.8}
                      transform={`translate(16 33) rotate(${angle})`}
                      fill={colors.textInverse}
                      stroke={colors.accent}
                      strokeWidth={1.6}
                    />
                  ))}
                </Svg>
              </View>
            </View>
          </View>
        </View>
        <Icon name="profile" color={colors.textTertiary} />
      </View>
      <TapMark x="50%" y={330} />
    </>
  );
}

function Choice({ on, children }: { on: boolean; children: ReactNode }) {
  const styles = useStyles();
  return (
    <View style={[styles.choice, on && styles.choiceOn]}>
      <Text style={[styles.choiceText, on && styles.choiceTextOn]}>{children}</Text>
    </View>
  );
}

/** A finger's tap: a ring with a dot in it. */
function TapMark({ x, y, size = 46 }: { x: `${number}%`; y: number; size?: number }) {
  const styles = useStyles();
  return (
    <View style={[styles.tap, { left: x, top: y - size / 2, width: size, height: size, marginLeft: -size / 2, borderRadius: size / 2 }]}>
      <View style={[styles.tapDot, { borderRadius: size / 2 }]} />
    </View>
  );
}

// 3. Track it at the table: the phone flat in the middle, four seats in flat mana colours, the far two
// upside down, the centre button tapped; the gestures keyed under it

const SEAT_PANELS = [
  { color: 'manaU', life: 38, far: true },
  { color: 'manaG', life: 40, far: true },
  { color: 'manaR', life: 33, far: false },
  { color: 'manaW', life: 29, far: false },
] as const;

function TrackPicture() {
  const styles = useStyles();
  const { colors, name } = useTheme();
  const ink = name === 'night' ? colors.textInverse : colors.textPrimary;
  return (
    <>
      <View style={[styles.phone, elevationStyle(name, 2)]}>
        <Ring color={colors.lineStrong} width={2} radius={18} />
        {[0, 1].map((row) => (
          <View key={row} style={styles.phoneRow}>
            {SEAT_PANELS.slice(row * 2, row * 2 + 2).map((panel) => (
              <View key={panel.color} style={[styles.lifePanel, { backgroundColor: colors[panel.color] }, panel.far && styles.far]}>
                <Text style={[styles.sign, styles.signLeft, { color: ink }]}>−</Text>
                <Text style={[styles.life, { color: ink }]}>{panel.life}</Text>
                <Text style={[styles.sign, styles.signRight, { color: ink }]}>+</Text>
              </View>
            ))}
          </View>
        ))}
        <View style={styles.centre} />
      </View>
      <TapMark x="50%" y={117} size={56} />
      <View style={styles.calls}>
        {LEARN_TRACK_CALLS.map((call) => (
          <View key={call.gesture} style={styles.call}>
            <View style={[styles.key, call.accent && styles.keyAccent]}>
              <Text style={[styles.keyText, call.accent && styles.keyTextAccent]}>{call.gesture}</Text>
            </View>
            <Text style={styles.callText}>{call.does}</Text>
          </View>
        ))}
      </View>
    </>
  );
}

// 4. Stats: win rate by table size, a trend, a rival head to head

const TABLE_SIZES = [
  { label: '3 players', share: 64, value: '40%', best: true },
  { label: '4 players', share: 30, value: '18%', best: false },
  { label: '5 players', share: 44, value: '27%', best: false },
];
const TREND = 'M0 46 L30 40 L52 22 L74 30 L98 26 L122 38 L150 32 L176 44 L200 36 L226 40 L252 24 L276 28 L300 14';

function StatsPicture({ art }: { art: readonly string[] }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const [rival] = learnArt(art, 1, 1);
  return (
    <>
      <View style={[styles.stack, { top: 26 }]}>
        <Text style={styles.pictureTitle}>Win rate</Text>
        {TABLE_SIZES.map((row) => (
          <View key={row.label} style={styles.bar}>
            <Text style={styles.barLabel}>{row.label}</Text>
            <View style={styles.track}>
              <View style={[styles.fill, { width: `${row.share}%`, backgroundColor: row.best ? colors.accent : colors.textTertiary }]} />
            </View>
            <Text style={styles.barValue}>{row.value}</Text>
          </View>
        ))}
      </View>
      <View style={[styles.stack, { top: 168 }]}>
        <Text style={styles.pictureTitle}>Trend</Text>
        <View>
          <Svg width="100%" height={64} viewBox="0 0 300 64" preserveAspectRatio="none">
            <Path d={TREND} fill="none" stroke={colors.accent} strokeWidth={2.5} strokeLinejoin="round" />
          </Svg>
          <View style={styles.trendEnd} />
        </View>
      </View>
      <View style={[styles.stack, { top: 268 }]}>
        <Text style={styles.pictureTitle}>Rivals</Text>
        <View style={styles.rival}>
          <ArtThumb src={rival} width={34} />
          <Text style={styles.rivalText}>Head to head</Text>
          <Text style={styles.rivalScore}>6–4</Text>
        </View>
      </View>
    </>
  );
}

// 5. Power: the figure, its bracket lit on the band, and what it is made of

function PowerPicture() {
  const styles = useStyles();
  return (
    <View style={[styles.stack, { top: 30 }]}>
      <Text style={styles.power}>7.3</Text>
      <Text variant="bodyS" color="textSecondary" style={styles.powerWord}>
        Power
      </Text>
      <BracketBand size="m" lit={4} caret={7.3} style={styles.band} />
      <View style={styles.parts}>
        <Part value="6.1" word="Deck list" />
        <Text style={styles.operator}>+</Text>
        <Part value="+1.2" word="Results" tone="gain" />
        <Text style={styles.operator}>=</Text>
        <Part value="7.3" word="Power" tone="sum" />
      </View>
    </View>
  );
}

function Part({ value, word, tone }: { value: string; word: string; tone?: 'gain' | 'sum' }) {
  const styles = useStyles();
  const { colors, radius } = useTheme();
  return (
    <View style={styles.part}>
      {tone === 'sum' ? <Ring color={colors.accent} width={1.5} radius={radius.sm} /> : null}
      <Text style={[styles.partValue, tone === 'gain' && { color: colors.signalGain }, tone === 'sum' && { color: colors.accent }]}>{value}</Text>
      <Text variant="caption" color="textSecondary" style={styles.partWord}>
        {word}
      </Text>
    </View>
  );
}

// 6. Events and game nights: a night with its answers, and a tournament's standings

const ANSWERS = ['Going', 'Maybe', 'Can’t'];
const STANDINGS = [
  { place: 1, share: 86, points: 11 },
  { place: 2, share: 64, points: 8 },
  { place: 3, share: 48, points: 6 },
];

function EventsPicture({ art }: { art: readonly string[] }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const faces = learnArt(art, STANDINGS.length, 4);
  return (
    <>
      <View style={[styles.card, { top: 30 }]}>
        <View style={styles.night}>
          <View style={styles.date}>
            <Text style={styles.dateDay}>FRI</Text>
            <Text style={styles.dateNumber}>20</Text>
          </View>
          <View style={styles.nightWords}>
            <Text style={styles.nightName}>Game night</Text>
            <Text variant="bodyS" color="textSecondary">
              7:00 pm · 4h
            </Text>
          </View>
        </View>
        <View style={styles.answers}>
          {ANSWERS.map((answer, index) => (
            <View key={answer} style={[styles.answer, index === 0 && styles.choiceOn]}>
              <Text style={[styles.answerText, index === 0 && styles.choiceTextOn]}>{answer}</Text>
            </View>
          ))}
        </View>
      </View>
      <View style={[styles.card, styles.tournament, { top: 214 }]}>
        <View style={styles.tournamentHead}>
          <Icon name="medal" size={18} color={colors.accent} />
          <Text style={styles.tournamentName}>Tournament</Text>
        </View>
        {STANDINGS.map((row, index) => (
          <View key={row.place} style={styles.standing}>
            <Text style={[styles.place, row.place === 1 && { color: colors.accent }]}>{row.place}</Text>
            <ArtThumb src={faces[index]} width={30} />
            <View style={[styles.track, styles.standingTrack]}>
              <View style={[styles.fill, { width: `${row.share}%`, backgroundColor: row.place === 1 ? colors.accent : colors.textTertiary }]} />
            </View>
            <Text style={styles.points}>{row.points}</Text>
          </View>
        ))}
      </View>
    </>
  );
}

const useStyles = makeStyles(({ colors, radius, space, type }) => ({
  frame: { flex: 1, maxHeight: LEARN_FRAME_H, overflow: 'hidden', borderRadius: radius.md, backgroundColor: colors.bgSurface },
  inner: { position: 'absolute', left: 0, top: 0, height: LEARN_FRAME_H, transformOrigin: 'top left' },

  // 1
  table: {
    position: 'absolute',
    left: '50%',
    top: '50%',
    width: TABLE,
    height: TABLE,
    marginLeft: -TABLE / 2,
    marginTop: -TABLE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: TABLE / 2,
    backgroundColor: colors.bgSunken,
  },
  seat: { position: 'absolute', padding: SEAT_GAP, borderRadius: radius.full, backgroundColor: colors.bgSurface },
  seatArt: { width: SEAT, height: SEAT, borderRadius: SEAT / 2, overflow: 'hidden', backgroundColor: colors.bgRaised },

  // 2
  newGame: { position: 'absolute', left: 24, right: 24, top: 34, padding: space[4], borderRadius: radius.sm, backgroundColor: colors.bgRaised },
  choiceLabel: { ...type.label, color: colors.textSecondary, marginBottom: space[2] },
  choices: { flexDirection: 'row', gap: 6 },
  choicesGap: { marginBottom: 14 },
  choice: { flex: 1, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: radius.sm, backgroundColor: colors.bgSunken },
  choiceOn: { backgroundColor: colors.accent },
  choiceText: { fontFamily: type.displayM.fontFamily, fontSize: 17, lineHeight: 20, color: colors.textSecondary, fontVariant: ['lining-nums'] },
  choiceTextOn: { color: colors.actionPrimaryFg },
  miniBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 92,
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'flex-start',
    paddingTop: 14,
    backgroundColor: colors.bgCanvas,
    borderTopWidth: 1,
    borderTopColor: colors.lineSubtle,
  },
  // The disc in a ring of canvas, haloed twice in the accent's soft tint
  discHalo: { width: 96, height: 96, marginTop: -40 - 16, alignItems: 'center', justifyContent: 'center', borderRadius: 48, backgroundColor: colors.accentSoft },
  discHaloInner: { width: 82, height: 82, alignItems: 'center', justifyContent: 'center', borderRadius: 41, backgroundColor: colors.accentSoft },
  discGap: { width: 76, height: 76, alignItems: 'center', justifyContent: 'center', borderRadius: 38, backgroundColor: colors.bgCanvas },
  disc: { width: 64, height: 64, alignItems: 'center', justifyContent: 'center', borderRadius: 32, backgroundColor: colors.accent },
  tap: { position: 'absolute', borderWidth: 2, borderColor: colors.textPrimary, opacity: 0.9, padding: 12 },
  tapDot: { flex: 1, backgroundColor: colors.textPrimary },

  // 3
  phone: {
    position: 'absolute',
    left: '50%',
    top: 42,
    width: 300,
    height: 150,
    marginLeft: -150,
    padding: 7,
    gap: 5,
    borderRadius: 18,
    backgroundColor: colors.bgCanvas,
  },
  phoneRow: { flex: 1, flexDirection: 'row', gap: 5 },
  lifePanel: { flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 9 },
  far: { transform: [{ rotate: '180deg' }] },
  life: { fontFamily: type.statL.fontFamily, fontSize: 42, lineHeight: 46, fontVariant: ['tabular-nums'] },
  sign: { position: 'absolute', top: '50%', marginTop: -12, fontFamily: type.body.fontFamily, fontSize: 20, lineHeight: 24, opacity: 0.55 },
  signLeft: { left: 10 },
  signRight: { right: 10 },
  centre: {
    position: 'absolute',
    left: '50%',
    top: '50%',
    width: 34,
    height: 34,
    marginLeft: -17,
    marginTop: -17,
    borderRadius: 17,
    borderWidth: 3,
    borderColor: colors.textPrimary,
    backgroundColor: colors.bgCanvas,
  },
  calls: { position: 'absolute', left: 22, right: 22, top: 226, gap: 10 },
  call: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  key: { width: 92, height: 34, alignItems: 'center', justifyContent: 'center', borderRadius: radius.sm, backgroundColor: colors.bgRaised },
  keyAccent: { backgroundColor: colors.accentSoft },
  keyText: { fontFamily: type.title.fontFamily, fontSize: 13, lineHeight: 16, color: colors.textPrimary },
  keyTextAccent: { color: colors.accent },
  callText: { flex: 1, fontFamily: type.title.fontFamily, fontSize: 15, lineHeight: 18, color: colors.textPrimary },

  // 4
  stack: { position: 'absolute', left: 22, right: 22 },
  pictureTitle: { ...type.title, color: colors.textSecondary, marginBottom: 10 },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10 },
  barLabel: { width: 70, fontFamily: type.title.fontFamily, fontSize: 14, lineHeight: 16, color: colors.textPrimary },
  track: { flex: 1, height: 10, overflow: 'hidden', borderRadius: 2, backgroundColor: colors.bgSunken },
  fill: { height: '100%', borderRadius: 2 },
  barValue: { width: 40, textAlign: 'right', fontFamily: type.title.fontFamily, fontSize: 14, lineHeight: 16, color: colors.textPrimary, fontVariant: ['tabular-nums'] },
  trendEnd: { position: 'absolute', right: -4, top: 10, width: 8, height: 8, borderRadius: 4, backgroundColor: colors.accent },
  rival: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: space[2], paddingVertical: 10, paddingHorizontal: space[3], borderRadius: radius.sm, backgroundColor: colors.bgRaised },
  rivalText: { flex: 1, fontFamily: type.title.fontFamily, fontSize: 14, lineHeight: 16, color: colors.textPrimary },
  rivalScore: { fontFamily: type.statL.fontFamily, fontSize: 18, lineHeight: 20, color: colors.textPrimary, fontVariant: ['tabular-nums'] },

  // 5
  power: { fontFamily: type.life.fontFamily, fontSize: 96, lineHeight: 100, letterSpacing: -2, color: colors.textPrimary },
  powerWord: { marginTop: space[1] },
  band: { marginTop: 30 },
  parts: { flexDirection: 'row', alignItems: 'center', marginTop: space[6] },
  part: { flex: 1, paddingVertical: 14, paddingHorizontal: space[2], borderRadius: radius.sm, backgroundColor: colors.bgRaised },
  partValue: { fontFamily: type.statL.fontFamily, fontSize: 24, lineHeight: 26, color: colors.textPrimary, fontVariant: ['tabular-nums'] },
  partWord: { marginTop: 6 },
  operator: { width: 22, textAlign: 'center', fontFamily: type.title.fontFamily, fontSize: 16, lineHeight: 20, color: colors.textTertiary },

  // 6
  card: { position: 'absolute', left: 22, right: 22, padding: space[4], borderRadius: radius.sm, backgroundColor: colors.bgRaised },
  night: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  date: { width: 56, height: 60, alignItems: 'center', justifyContent: 'center', gap: 3, borderRadius: 10, backgroundColor: colors.bgSunken },
  dateDay: { fontFamily: type.title.fontFamily, fontSize: 11, lineHeight: 12, letterSpacing: 0.7, color: colors.accent },
  dateNumber: { fontFamily: type.life.fontFamily, fontSize: 26, lineHeight: 28, color: colors.textPrimary, fontVariant: ['lining-nums'] },
  nightWords: { flex: 1, minWidth: 0 },
  nightName: { fontFamily: type.displayM.fontFamily, fontSize: 19, lineHeight: 23, color: colors.textPrimary },
  answers: { flexDirection: 'row', gap: 6, marginTop: 14 },
  answer: { flex: 1, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: radius.sm, backgroundColor: colors.bgSunken },
  answerText: { fontFamily: type.title.fontFamily, fontSize: 14, lineHeight: 16, color: colors.textSecondary },
  tournament: { paddingVertical: 14 },
  tournamentHead: { flexDirection: 'row', alignItems: 'center', gap: space[2], marginBottom: 10 },
  tournamentName: { fontFamily: type.displayM.fontFamily, fontSize: 16, lineHeight: 20, color: colors.textPrimary },
  standing: { flexDirection: 'row', alignItems: 'center', gap: space[2], paddingVertical: 6 },
  place: { width: 22, fontFamily: type.statL.fontFamily, fontSize: 15, lineHeight: 18, color: colors.textTertiary },
  standingTrack: { height: 8, marginHorizontal: 2 },
  points: { width: 40, textAlign: 'right', fontFamily: type.statL.fontFamily, fontSize: 15, lineHeight: 18, color: colors.textPrimary, fontVariant: ['tabular-nums'] },
}));
