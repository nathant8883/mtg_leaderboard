import type { EventPodAssignment, EventResponse, EventRound } from '@podpal/api-client';
import { eventPodName, eventPodSeats, initial, type EventPodSeat } from '@podpal/core';
import { nightColors } from '@podpal/tokens';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { ART_SHADE, LiveDot, ON_ART } from '@/features/events/parts';
import { makeStyles, useTheme } from '@/theme';
import { Art, Icon, Text } from '@/ui';

/** One player's tile in a pod: their deck's art, the crown if they won, their name. */
function SeatTile({ seat }: { seat: EventPodSeat }) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <Art
      src={seat.art}
      muted={seat.beaten}
      style={styles.seat}
      fallback={
        <View style={styles.initial}>
          <Text style={styles.initialText}>{initial(seat.player_name)}</Text>
        </View>
      }
    >
      {seat.winner ? (
        <View style={styles.crown} accessible accessibilityRole="image" accessibilityLabel="Winner">
          <Icon name="crown" size={14} color={colors.accent} />
        </View>
      ) : null}
      <Text style={styles.name} numberOfLines={1}>
        {seat.player_name}
      </Text>
    </Art>
  );
}

/** Seats in rows of `columns`; a short last row keeps its tiles the width of the others. */
function seatRows(seats: EventPodSeat[], columns: number): (EventPodSeat | null)[][] {
  const rows: (EventPodSeat | null)[][] = [];
  for (let start = 0; start < seats.length; start += columns) {
    const row: (EventPodSeat | null)[] = seats.slice(start, start + columns);
    while (row.length < columns) row.push(null);
    rows.push(row);
  }
  return rows;
}

interface PodTileProps {
  event: EventResponse;
  round: EventRound;
  pod: EventPodAssignment;
  /** The only pod of its round: its players in one line across the page. */
  alone: boolean;
}

/** A pod as a block of art tiles, one per player. A finished pod opens its game. */
function PodTile({ event, round, pod, alone }: PodTileProps) {
  const styles = useStyles();
  const seats = eventPodSeats(event, round, pod);
  const name = eventPodName(event, pod.pod_index);
  const pair = seats.length <= 2;
  // Only a running event has a pod being played: one cancelled mid-game keeps the pod's last state
  const live = event.status === 'active' && pod.match_status === 'in_progress';
  const rows = seatRows(seats, pair ? 2 : alone ? 4 : 2);
  const tiles = (
    <>
      {rows.map((row, index) => (
        <View key={index} style={styles.seatRow}>
          {row.map((seat, column) => (seat ? <SeatTile key={seat.player_id} seat={seat} /> : <View key={`empty-${column}`} style={styles.seat} />))}
        </View>
      ))}
      {live ? <LiveDot onArt style={styles.live} /> : null}
    </>
  );
  const shape = [styles.pod, pair || alone ? styles.podWide : styles.podSquare];
  const matchId = pod.match_status === 'completed' ? pod.match_id : null;

  if (matchId) {
    return (
      <Pressable
        style={shape}
        accessibilityRole="link"
        accessibilityLabel={name}
        onPress={() => router.push({ pathname: '/games/[matchId]', params: { matchId } })}
      >
        {tiles}
      </Pressable>
    );
  }
  return (
    <View style={shape} accessibilityLabel={name}>
      {tiles}
    </View>
  );
}

/** A round's pods, two to a row; a round with one pod lays its players out in a single line. */
export function EventPods({ event, round }: { event: EventResponse; round: EventRound }) {
  const styles = useStyles();
  const alone = round.pods.length === 1;
  const lines: EventPodAssignment[][] = [];
  for (let start = 0; start < round.pods.length; start += alone ? 1 : 2) lines.push(round.pods.slice(start, start + (alone ? 1 : 2)));
  return (
    <View style={styles.pods}>
      {lines.map((line, index) => (
        <View key={index} style={styles.line}>
          {line.map((pod) => (
            <PodTile key={pod.pod_index} event={event} round={round} pod={pod} alone={alone} />
          ))}
          {!alone && line.length === 1 ? <View style={styles.podGap} /> : null}
        </View>
      ))}
    </View>
  );
}

const useStyles = makeStyles(({ radius, space, type }) => ({
  pods: { gap: 10, marginTop: space[4] },
  line: { flexDirection: 'row', gap: 10 },
  pod: { flex: 1, gap: 2, borderRadius: radius.md, overflow: 'hidden' },
  podSquare: { aspectRatio: 1.15 },
  // A draft match's two players, or the only pod of its round
  podWide: { aspectRatio: 2.3 },
  podGap: { flex: 1 },
  seatRow: { flex: 1, flexDirection: 'row', gap: 2 },
  // A seat is on art, so it keeps the night colours in both themes
  seat: { flex: 1, backgroundColor: nightColors.bgRaised },
  initial: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  initialText: { fontFamily: type.displayM.fontFamily, fontSize: 28, lineHeight: 32, color: nightColors.textTertiary },
  crown: { position: 'absolute', top: 6, left: 6 },
  name: {
    position: 'absolute',
    left: 6,
    right: 6,
    bottom: 3,
    fontFamily: type.title.fontFamily,
    fontSize: 11,
    lineHeight: 14,
    color: ON_ART,
    textShadowColor: ART_SHADE,
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  live: { position: 'absolute', top: space[2], right: space[2] },
}));
