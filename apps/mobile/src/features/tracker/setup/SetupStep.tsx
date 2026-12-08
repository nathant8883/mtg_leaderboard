/** New game: how many players, their life, which way they face, and the table that gives */
import {
  FACING_LABELS,
  FACINGS,
  LIFE_PRESETS,
  PLAYER_COUNTS,
  isLifePreset,
  parseStartingLife,
  type Facing,
} from '@podpal/core';
import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Keyboard, Pressable, TextInput, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Edge, Tap, useReducedMotion } from '@/features/tracker/parts';
import { FacingGlyph } from '@/features/tracker/setup/FacingGlyph';
import { TablePreview } from '@/features/tracker/setup/TablePreview';
import { makeStyles, useTheme } from '@/theme';
import { AvatarStack, Button, Icon, IconButton, Text, type AvatarStackPerson } from '@/ui';

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Room kept between the field being typed in and the keyboard */
const ABOVE_KEYBOARD = 12;

export function SetupStep({
  initialPlayerCount,
  initialStartingLife,
  initialFacing = 'across',
  isQuickPlay,
  sameTable,
  onSameTable,
  onNext,
  onQuickPlay,
  onExit,
}: {
  initialPlayerCount: number;
  initialStartingLife: number;
  initialFacing?: Facing;
  /** Opened as Quick Play: nobody to seat, so one button starts the game */
  isQuickPlay: boolean;
  /** The faces of the last game's players. No chip without them. */
  sameTable?: readonly AvatarStackPerson[] | null;
  onSameTable?: () => void;
  /** Choose seats */
  onNext: (playerCount: number, startingLife: number, facing: Facing) => void;
  /** Skip seats, or Start in Quick Play: straight into a game of numbered players */
  onQuickPlay: (playerCount: number, startingLife: number, facing: Facing) => void;
  onExit: () => void;
}) {
  const styles = useStyles();
  const { colors, motion, radius } = useTheme();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const reduced = useReducedMotion();

  const [playerCount, setPlayerCount] = useState(PLAYER_COUNTS.includes(initialPlayerCount) ? initialPlayerCount : 4);
  const [startingLife, setStartingLife] = useState(initialStartingLife);
  const [facing, setFacing] = useState<Facing>(initialFacing);

  // Other: a life total typed in. While it is being typed the field holds whatever has been
  // typed so far; the game's life only follows once that is a life total.
  const [typing, setTyping] = useState(false);
  const [typed, setTyped] = useState('');
  const other = typing || !isLifePreset(startingLife);
  const otherText = typing ? typed : isLifePreset(startingLife) ? '' : String(startingLife);
  const field = useRef<ComponentRef<typeof TextInput>>(null);
  const fieldBox = useRef<ComponentRef<typeof View>>(null);

  const typeLife = (text: string) => {
    const digits = text.replace(/\D/g, '').slice(0, 3);
    setTyped(digits);
    const life = parseStartingLife(digits);
    if (life !== null) setStartingLife(life);
  };

  // The keyboard of a phone on its side covers the field: the screen moves up just far enough to show it
  const lift = useSharedValue(0);
  useEffect(() => {
    const move = (to: number) => lift.set(reduced ? to : withTiming(to, { duration: motion.base }));
    const shown = Keyboard.addListener('keyboardDidShow', (event) => {
      fieldBox.current?.measureInWindow((_x, y, _width, height) => {
        const covered = y + height + ABOVE_KEYBOARD - event.endCoordinates.screenY;
        if (covered > 0) move(-covered);
      });
    });
    const hidden = Keyboard.addListener('keyboardDidHide', () => {
      move(0);
      field.current?.blur();
    });
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, [lift, motion.base, reduced]);
  const lifted = useAnimatedStyle(() => ({ transform: [{ translateY: lift.get() }] }));

  // The mock is a phone on its side, 844 by 390; narrower phones close up, wider ones keep the sheet in the middle
  const leftWidth = clamp(window.width * 0.36, 248, 300);
  const frame: ViewStyle = {
    columnGap: clamp(window.width * 0.04, 20, 34),
    paddingTop: Math.max(18, insets.top),
    paddingRight: Math.max(clamp(window.width * 0.047, 20, 40), insets.right),
    paddingBottom: Math.max(20, insets.bottom),
    paddingLeft: Math.max(clamp(window.width * 0.052, 20, 44), insets.left),
  };
  const short = window.height < 360;
  const chipHeight = clamp(window.height * 0.123, 40, 48);

  return (
    <Pressable style={styles.screen} onPress={Keyboard.dismiss} accessible={false} focusable={false}>
      <Animated.View style={[styles.wrap, frame, lifted]}>
        <View style={[styles.left, { width: leftWidth, gap: short ? 8 : 16 }]}>
          <View style={styles.head}>
            <IconButton icon="close" label="Close" onPress={onExit} />
            <Text variant="displayM" accessibilityRole="header">
              New game
            </Text>
          </View>

          <Pick label="Players">
            {PLAYER_COUNTS.map((count) => (
              <Choice key={count} label={String(count)} on={playerCount === count} height={chipHeight} onPress={() => setPlayerCount(count)}>
                {(ink) => <Text style={[styles.figure, { color: ink }]}>{count}</Text>}
              </Choice>
            ))}
          </Pick>

          <Pick label="Life">
            {LIFE_PRESETS.map((life) => (
              <Choice
                key={life}
                label={String(life)}
                on={!typing && startingLife === life}
                height={chipHeight}
                onPress={() => {
                  Keyboard.dismiss();
                  setTyping(false);
                  setStartingLife(life);
                }}
              >
                {(ink) => <Text style={[styles.figure, { color: ink }]}>{life}</Text>}
              </Choice>
            ))}
            <View ref={fieldBox} style={[styles.chip, styles.other, { height: chipHeight }, other && styles.chipOn]}>
              {other ? null : <Edge radius={radius.md} />}
              <TextInput
                ref={field}
                accessibilityLabel="Other life"
                value={otherText}
                onChangeText={typeLife}
                onFocus={() => {
                  setTyped(isLifePreset(startingLife) ? '' : String(startingLife));
                  setTyping(true);
                }}
                onBlur={() => setTyping(false)}
                onSubmitEditing={() => field.current?.blur()}
                placeholder="Other"
                placeholderTextColor={other ? colors.textInverse : colors.textSecondary}
                selectionColor={other ? colors.textInverse : colors.accent}
                keyboardType="number-pad"
                inputMode="numeric"
                returnKeyType="done"
                maxLength={3}
                autoCorrect={false}
                textAlign="center"
                style={[
                  styles.field,
                  // Its name is set like a word; a number typed into it like the other totals
                  otherText ? styles.fieldFigure : styles.fieldName,
                  { color: other ? colors.textInverse : colors.textSecondary },
                ]}
              />
            </View>
          </Pick>

          <Pick label="Facing">
            {FACINGS.map((way) => (
              <Choice key={way} label={FACING_LABELS[way]} on={facing === way} height={56} onPress={() => setFacing(way)} style={styles.facing}>
                {(ink) => (
                  <>
                    <FacingGlyph facing={way} color={ink} />
                    <Text style={[styles.word, { color: ink }]} numberOfLines={1}>
                      {FACING_LABELS[way]}
                    </Text>
                  </>
                )}
              </Choice>
            ))}
          </Pick>
        </View>

        <View style={styles.right}>
          {sameTable && sameTable.length > 0 && onSameTable ? (
            <Tap onPress={onSameTable} accessibilityLabel="Same table" style={styles.again}>
              <Edge radius={radius.md} />
              <AvatarStack people={sameTable} max={6} />
              <Text style={styles.againWords} numberOfLines={1}>
                Same table
              </Text>
              <Icon name="next" size={16} color={colors.textTertiary} />
            </Tap>
          ) : null}

          <View style={styles.stage}>
            <TablePreview playerCount={playerCount} life={startingLife} facing={facing} />
          </View>

          <View style={styles.foot}>
            {isQuickPlay ? (
              <Button style={styles.go} labelStyle={styles.goWords} onPress={() => onQuickPlay(playerCount, startingLife, facing)}>
                Start
              </Button>
            ) : (
              <>
                <Button variant="ghost" labelStyle={styles.skipWords} onPress={() => onQuickPlay(playerCount, startingLife, facing)}>
                  Skip seats
                </Button>
                <Button style={styles.go} labelStyle={styles.goWords} onPress={() => onNext(playerCount, startingLife, facing)}>
                  Choose seats
                </Button>
              </>
            )}
          </View>
        </View>
      </Animated.View>
    </Pressable>
  );
}

function Pick({ label, children }: { label: string; children: ReactNode }) {
  const styles = useStyles();
  return (
    <View accessibilityLabel={label}>
      <Text variant="label" color="textSecondary" style={styles.pickLabel}>
        {label}
      </Text>
      <View style={styles.chips}>{children}</View>
    </View>
  );
}

/** One of a row of choices: a player count, a life total, a facing */
function Choice({
  label,
  on,
  height,
  onPress,
  style,
  children,
}: {
  label: string;
  on: boolean;
  height: number;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
  /** Drawn in the ink of its state */
  children: (ink: string) => ReactNode;
}) {
  const styles = useStyles();
  const { colors, radius } = useTheme();
  return (
    <Tap
      onPress={onPress}
      accessibilityLabel={label}
      accessibilityState={{ selected: on }}
      aria-pressed={on}
      style={[styles.chip, { height }, on && styles.chipOn, style]}
    >
      {on ? null : <Edge radius={radius.md} />}
      {children(on ? colors.textInverse : colors.textSecondary)}
    </Tap>
  );
}

const useStyles = makeStyles(({ colors, radius, space, type }) => ({
  screen: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bgCanvas },
  wrap: { width: '100%', maxWidth: 960, height: '100%', maxHeight: 460, flexDirection: 'row' },
  left: { minHeight: 0 },
  right: { flex: 1, minWidth: 0, minHeight: 0 },
  head: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  pickLabel: { marginBottom: 7 },
  chips: { flexDirection: 'row', gap: space[2] },
  chip: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    backgroundColor: colors.bgSurface,
  },
  chipOn: { backgroundColor: colors.accent },
  figure: { fontFamily: type.displayM.fontFamily, fontSize: 23, lineHeight: 27, fontVariant: ['lining-nums'], includeFontPadding: false },
  word: { fontFamily: type.title.fontFamily, fontSize: 13, lineHeight: 15, includeFontPadding: false },
  other: { flex: 0.9 },
  field: { alignSelf: 'stretch', flex: 1, padding: 0, textAlign: 'center', includeFontPadding: false },
  fieldName: { fontFamily: type.title.fontFamily, fontSize: 14 },
  fieldFigure: { fontFamily: type.displayM.fontFamily, fontSize: 23, fontVariant: ['lining-nums'] },
  facing: { gap: 6 },
  again: {
    alignSelf: 'flex-end',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: space[2],
    paddingHorizontal: space[3],
    borderRadius: radius.md,
    backgroundColor: colors.bgSurface,
  },
  againWords: { fontFamily: type.title.fontFamily, fontSize: 14, lineHeight: 16, color: colors.textPrimary, includeFontPadding: false },
  stage: { flex: 1, minHeight: 0, paddingVertical: space[2] },
  foot: { flexDirection: 'row', gap: 10 },
  go: { flex: 1 },
  goWords: { fontSize: 17 },
  skipWords: { color: colors.textSecondary },
}));
