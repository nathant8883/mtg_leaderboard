/**
 * "How it went", edited: who went first, then everyone in the order they went out, each with
 * who knocked them out or Scooped, and the winner last with Alt win. A row's grip drags it into
 * another place; dropping someone last makes them the winner.
 */
import {
  draftStory,
  moveDraftFinish,
  ordinal,
  setDraftFirst,
  setDraftOut,
  type DraftStoryRow,
  type GameDraft,
} from '@podpal/core';
import { View, type LayoutChangeEvent } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { makeStyles, useTheme } from '@/theme';
import { Art, Chip, Icon, Text, useArt } from '@/ui';

const NODE = 44;
const GRIP = 14;

export interface StoryEditorProps {
  draft: GameDraft;
  /** Given how to change the draft as it stands: a drag can end after other changes. */
  onChange: (update: (draft: GameDraft) => GameDraft) => void;
}

interface Slot {
  y: number;
  height: number;
}

export function StoryEditor({ draft, onChange }: StoryEditorProps) {
  const styles = useStyles();
  const rows = draftStory(draft);
  // Where each row sits, for the drag to know what it is over
  const slots = useSharedValue<Slot[]>([]);
  const dragging = useSharedValue(-1);
  const over = useSharedValue(-1);
  const offset = useSharedValue(0);

  const move = (from: number, to: number) => {
    if (from !== to) onChange((now) => moveDraftFinish(now, from, to));
  };

  if (draft.seats.length === 0) return null;

  return (
    <View accessibilityRole="list">
      <View style={styles.row}>
        <View style={styles.gripSpace} />
        <View style={[styles.node, styles.nodePlain]}>
          <Icon name="dice" size={20} />
        </View>
        <View style={styles.what}>
          <Text variant="title">Went first</Text>
          <View style={styles.picks}>
            {draft.seats.map((seat) => (
              <Chip
                key={seat.player_id}
                variant={draft.first_player_id === seat.player_id ? 'accent' : 'default'}
                accessibilityLabel={`${seat.player_name} went first`}
                onPress={() => onChange((now) => setDraftFirst(now, seat.player_id))}
                style={styles.pick}
              >
                {seat.player_name}
              </Chip>
            ))}
          </View>
        </View>
      </View>
      {rows.map((row, index) => (
        <StoryRow
          key={row.seat.player_id}
          row={row}
          index={index}
          count={rows.length}
          slots={slots}
          dragging={dragging}
          over={over}
          offset={offset}
          onMove={move}
          onOut={(how) => onChange((now) => setDraftOut(now, row.seat.player_id, how))}
          onAltWin={() => onChange((now) => ({ ...now, alt_win: !now.alt_win }))}
          altWin={draft.alt_win}
        />
      ))}
    </View>
  );
}

interface StoryRowProps {
  row: DraftStoryRow;
  index: number;
  count: number;
  slots: SharedValue<Slot[]>;
  dragging: SharedValue<number>;
  over: SharedValue<number>;
  offset: SharedValue<number>;
  onMove: (from: number, to: number) => void;
  onOut: (how: { type: 'kill'; by: string } | { type: 'scoop' }) => void;
  onAltWin: () => void;
  altWin: boolean;
}

function StoryRow({ row, index, count, slots, dragging, over, offset, onMove, onOut, onAltWin, altWin }: StoryRowProps) {
  const styles = useStyles();
  const { colors } = useTheme();
  const art = useArt(row.seat.commander_image_url);
  const name = row.seat.player_name;

  const measure = (event: LayoutChangeEvent) => {
    const { y, height } = event.nativeEvent.layout;
    const next = [...slots.get()];
    next[index] = { y, height };
    slots.set(next);
  };

  const pan = usePanGesture({
    activeOffsetY: [-4, 4],
    onActivate: () => {
      'worklet';
      dragging.set(index);
      over.set(index);
      offset.set(0);
    },
    onUpdate: (event) => {
      'worklet';
      offset.set(event.translationY);
      const all = slots.get();
      const mine = all[index];
      if (!mine) return;
      const centre = mine.y + mine.height / 2 + event.translationY;
      let target = 0;
      for (let i = 0; i < Math.min(all.length, count); i++) {
        if (i === index || !all[i]) continue;
        if (all[i].y + all[i].height / 2 < centre) target++;
      }
      over.set(target);
    },
    onDeactivate: () => {
      'worklet';
      const to = over.get();
      dragging.set(-1);
      over.set(-1);
      offset.set(0);
      if (to >= 0 && to !== index) scheduleOnRN(onMove, index, to);
    },
  });

  const motion = useAnimatedStyle(() => {
    const from = dragging.get();
    if (from < 0) return { transform: [{ translateY: 0 }], zIndex: 0, opacity: 1 };
    if (from === index) return { transform: [{ translateY: offset.get() }], zIndex: 10, opacity: 0.92 };
    const to = over.get();
    const moved = slots.get()[from]?.height ?? 0;
    let shift = 0;
    if (to >= 0) {
      if (from < index && index <= to) shift = -moved;
      else if (to <= index && index < from) shift = moved;
    }
    return { transform: [{ translateY: withTiming(shift, { duration: 120 }) }], zIndex: 0, opacity: 1 };
  });

  const out = row.out;
  return (
    <Animated.View style={[styles.row, motion]} onLayout={measure}>
      <View style={styles.line} />
      <GestureDetector gesture={pan}>
        <View
          style={styles.grip}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={`Move ${name}`}
          accessibilityActions={[
            { name: 'increment', label: 'Move down' },
            { name: 'decrement', label: 'Move up' },
          ]}
          onAccessibilityAction={(event) => {
            if (event.nativeEvent.actionName === 'increment' && index < count - 1) onMove(index, index + 1);
            if (event.nativeEvent.actionName === 'decrement' && index > 0) onMove(index, index - 1);
          }}
          hitSlop={{ left: 14, right: 8 }}
        >
          <View style={styles.bars}>
            <View style={styles.bar} />
            <View style={styles.bar} />
            <View style={styles.bar} />
          </View>
        </View>
      </GestureDetector>
      <View style={styles.nodeWrap}>
        {row.isWinner ? <View style={styles.winRing} /> : null}
        {art.shown ? (
          <Art src={row.seat.commander_image_url} position={{ top: '25%', left: '50%' }} muted={!row.isWinner} style={styles.node} />
        ) : (
          <View style={[styles.node, styles.nodePlain]}>
            <Icon name="deck" size={20} color={colors.textTertiary} />
          </View>
        )}
      </View>
      <View style={styles.what}>
        <View style={styles.titleLine}>
          <Text variant="title" color={row.isWinner ? 'accent' : 'textPrimary'} numberOfLines={1} style={styles.name}>
            {row.isWinner ? `${name} wins` : name}
          </Text>
          {row.place != null ? <Text style={[styles.place, row.isWinner && { color: colors.accent }]}>{ordinal(row.place)}</Text> : null}
        </View>
        <View style={styles.picks}>
          {row.isWinner ? (
            <Chip variant={altWin ? 'accent' : 'default'} icon="bolt" onPress={onAltWin} style={styles.pick} accessibilityLabel="Alt win">
              Alt win
            </Chip>
          ) : (
            <>
              {row.others.map((other) => {
                const on = out?.type === 'kill' && out.by === other.player_id;
                return (
                  <Chip
                    key={other.player_id}
                    variant={on ? 'accent' : 'default'}
                    icon="swords"
                    onPress={() => onOut({ type: 'kill', by: other.player_id })}
                    accessibilityLabel={`Out to ${other.player_name}`}
                    style={styles.pick}
                  >
                    {other.player_name}
                  </Chip>
                );
              })}
              <Chip
                variant={out?.type === 'scoop' ? 'accent' : 'default'}
                icon="flag"
                onPress={() => onOut({ type: 'scoop' })}
                accessibilityLabel="Scooped"
                style={styles.pick}
              >
                Scooped
              </Chip>
            </>
          )}
        </View>
      </View>
    </Animated.View>
  );
}

const useStyles = makeStyles(({ colors, radius, type }) => ({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 14, paddingVertical: 10, backgroundColor: colors.bgCanvas },
  // Joins this node to the one above
  line: { position: 'absolute', left: GRIP + 14 + NODE / 2 - 1, top: -10, width: 2, height: 20, backgroundColor: colors.lineStrong },
  gripSpace: { width: GRIP },
  grip: { width: GRIP, height: NODE, justifyContent: 'center' },
  bars: { height: 10, justifyContent: 'space-between' },
  bar: { height: 2, borderRadius: 1, backgroundColor: colors.textTertiary, opacity: 0.8 },
  nodeWrap: { width: NODE, height: NODE },
  node: { width: NODE, height: NODE, borderRadius: radius.full },
  nodePlain: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bgRaised },
  winRing: { position: 'absolute', top: -4, left: -4, right: -4, bottom: -4, borderRadius: radius.full, borderWidth: 2, borderColor: colors.accent },
  what: { flex: 1, minWidth: 0 },
  titleLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, minHeight: 22 },
  name: { flexShrink: 1 },
  place: { fontFamily: type.title.fontFamily, fontSize: 12, lineHeight: 15, color: colors.textTertiary, fontVariant: ['tabular-nums'] },
  picks: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  pick: { height: 30 },
}));
