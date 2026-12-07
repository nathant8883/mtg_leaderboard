import type { EventResponse } from '@podpal/api-client';
import { eventCardArt, eventChampion, eventDateBlock, eventIsLive, eventPlayerPhoto } from '@podpal/core';
import { webElevation } from '@podpal/tokens';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { alpha, ART_SHADE, LiveDot } from '@/features/events/parts';
import { makeStyles, useTheme } from '@/theme';
import { Art, AvatarStack, Icon, Text } from '@/ui';

export interface EventCardProps {
  event: EventResponse;
  /** The signed-in player, for the accent ring on their own face. */
  myId?: string | null;
  /**
   * Art for a player who has not played a deck in the event yet: one of their own decks, so an
   * event that has not started still has a face.
   */
  fallbackArt?: (playerId: string) => string | null | undefined;
  /** The home strip's shorter picture. */
  compact?: boolean;
}

/**
 * An event as a card: a mosaic of its decks (the champion's deck once it is over, or the picture
 * its organiser gave it), the date, the name, and who is in it. A running event carries the live
 * mark; a finished one names its champion.
 */
export function EventCard({ event, myId, fallbackArt, compact = false }: EventCardProps) {
  const styles = useStyles();
  const { colors, name } = useTheme();
  const art = eventCardArt(event, fallbackArt);
  const date = eventDateBlock(event.event_date);
  const champion = eventChampion(event);
  const live = eventIsLive(event);
  const cancelled = event.status === 'cancelled';

  return (
    <Pressable
      onPress={() => router.push({ pathname: '/events/[eventId]', params: { eventId: event.id } })}
      accessibilityRole="link"
      accessibilityLabel={event.name}
      style={({ pressed }) => [styles.card, { boxShadow: webElevation[name][1] }, pressed && styles.pressed]}
    >
      <View style={[styles.picture, compact && styles.pictureCompact]}>
        {art.kind === 'mosaic' ? (
          art.rows.map((row, index) => (
            <View key={index} style={styles.mosaicRow}>
              {row.map((src) => (
                <Art key={src} src={src} muted={cancelled} style={styles.tile}>
                  {cancelled ? null : <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.dim]} />}
                </Art>
              ))}
            </View>
          ))
        ) : (
          <Art src={art.src} position={{ top: '25%', left: '50%' }} style={styles.tile} />
        )}
      </View>

      <View style={styles.body}>
        {date ? (
          <View style={styles.date}>
            <Text style={styles.day}>{date.day}</Text>
            <Text style={styles.month}>{date.month}</Text>
          </View>
        ) : null}
        <View style={styles.main}>
          <Text variant="displayS" numberOfLines={1}>
            {event.name}
          </Text>
          {champion ? (
            <View style={styles.line} accessible accessibilityLabel={`Champion ${champion.player_name}`}>
              <Icon name="crown" size={16} color={colors.accent} />
              <Text variant="bodyS" numberOfLines={1} style={styles.shrink}>
                {champion.player_name}
              </Text>
            </View>
          ) : cancelled ? (
            <Text variant="bodyS" color="textTertiary" style={styles.state}>
              Cancelled
            </Text>
          ) : (
            <AvatarStack
              style={styles.state}
              max={5}
              people={event.players.map((player) => ({
                key: player.player_id,
                name: player.player_name,
                src: eventPlayerPhoto(player.avatar),
                me: player.player_id === myId,
              }))}
            />
          )}
        </View>
        {live ? <LiveDot /> : null}
      </View>
    </Pressable>
  );
}

const useStyles = makeStyles(({ colors, radius, space, type }) => ({
  card: { marginTop: space[4], borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.bgSurface },
  pressed: { backgroundColor: colors.bgRaised },
  // The decks in the event: one or two rows of tiles, every tile of a row the same width
  picture: { height: 120, gap: 2, backgroundColor: colors.bgRaised },
  pictureCompact: { height: 92 },
  mosaicRow: { flex: 1, flexDirection: 'row', gap: 2 },
  tile: { flex: 1 },
  dim: { backgroundColor: alpha(ART_SHADE, 0.2) },
  body: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingTop: space[3], paddingHorizontal: 14, paddingBottom: 14 },
  date: { width: 46, alignItems: 'center', flexShrink: 0 },
  day: { fontFamily: type.displayM.fontFamily, fontSize: 28, lineHeight: 30, color: colors.textPrimary },
  month: { fontFamily: type.title.fontFamily, fontSize: 12, lineHeight: 14, color: colors.textSecondary },
  main: { flex: 1, minWidth: 0 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 },
  state: { marginTop: 6 },
  shrink: { flexShrink: 1 },
}));
