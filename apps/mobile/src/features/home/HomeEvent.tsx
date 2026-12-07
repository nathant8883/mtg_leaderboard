import type { DeckLeaderboardEntry, EventResponse } from '@podpal/api-client';
import { homeDateBlock, homeEventArt, homeEventChampion, pickHomeEvent, type HomeStanding } from '@podpal/core';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { startCompletionAutoRetry, usePendingCompletions } from '@/features/events/completion/completionStore';
import { isRecent, type SavedEventMatch } from '@/features/events/match/savedEventMatch';
import { loadSavedEventMatch } from '@/features/events/match/savedEventMatchStore';
import { cardLift, onArt, Tap, tint } from '@/features/home/parts';
import { makeStyles, useTheme } from '@/theme';
import { Art, AvatarStack, avatarSrc, Group, Icon, Row, Section, Text } from '@/ui';

/** How many faces the card shows before it counts the rest. */
const FACES = 5;

export interface HomeEventProps {
  events: readonly EventResponse[];
  /** The deck leaderboard: an event that has not started borrows its players' best decks for art. */
  decks: readonly DeckLeaderboardEntry[];
  /** The player leaderboard, for the faces' photos. */
  standings: readonly HomeStanding[];
  meId?: string | null;
  style?: StyleProp<ViewStyle>;
}

/**
 * Events: the live event, or the next one, as a card (art, date block, name, faces), and the
 * way to events. A pod whose events are all finished shows the last one with its champion.
 * Nothing when the pod has no events.
 */
export function HomeEvent({ events, decks, standings, meId, style }: HomeEventProps) {
  const styles = useStyles();
  const { colors, name: theme } = useTheme();
  const syncing = usePendingCompletions().length;

  // Results of event games that could not be sent are tried again while the app is open
  useEffect(() => startCompletionAutoRetry(), []);

  const picked = pickHomeEvent(events);
  if (!picked) return null;
  const { event, state } = picked;

  const art = event.custom_image ? [event.custom_image] : homeEventArt(event, decks);
  const date = homeDateBlock(event.event_date);
  const champion = homeEventChampion(event);
  const photos = new Map(standings.map((entry) => [entry.player_id, avatarSrc(entry.custom_avatar, entry.picture)]));
  const people = event.players.map((player) => ({
    key: player.player_id,
    name: player.player_name,
    src: photos.get(player.player_id),
    me: player.player_id === meId,
  }));

  const said = [
    event.name,
    state === 'live' ? 'Live' : null,
    date ? `${date.month} ${date.day}` : null,
    state === 'last' && champion ? `Champion ${champion}` : `${people.length} players`,
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <Section
      style={style}
      title="Events"
      aside={syncing > 0 ? `${syncing} syncing` : undefined}
      link={{ href: '/events', accessibilityLabel: 'Events' }}
    >
      <Tap
        href={{ pathname: '/events/[eventId]', params: { eventId: event.id } }}
        label={said}
        testID="home-event"
        style={[styles.card, cardLift(theme)]}
      >
        {art.length > 0 ? (
          <View style={styles.mosaic}>
            {art.map((url) => (
              <Art key={url} src={url} style={styles.tile}>
                <View pointerEvents="none" style={styles.dim} />
              </Art>
            ))}
          </View>
        ) : null}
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
            <View style={styles.under}>
              {state === 'last' && champion ? (
                <>
                  <Icon name="crown" size={16} color={colors.accent} />
                  <Text variant="bodyS" numberOfLines={1}>
                    {champion}
                  </Text>
                </>
              ) : (
                <AvatarStack people={people} max={FACES} />
              )}
            </View>
          </View>
          {state === 'live' ? (
            <View style={styles.liveHalo} accessibilityRole="image" accessibilityLabel="Live">
              <View style={styles.live} />
            </View>
          ) : (
            <Icon name="next" size={18} color={colors.textTertiary} />
          )}
        </View>
      </Tap>
    </Section>
  );
}

/** An event game saved part-way on this device: the way back into it. Nothing when there is none. */
export function HomeEventResume({ style }: { style?: StyleProp<ViewStyle> }) {
  const [saved, setSaved] = useState<SavedEventMatch | null>(null);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void loadSavedEventMatch().then((found) => {
        if (active) setSaved(found && isRecent(found, Date.now()) ? found : null);
      });
      return () => {
        active = false;
      };
    }, []),
  );

  if (!saved) return null;
  return (
    <Group style={style}>
      <Row
        leading={<Icon name="play" size={20} />}
        title={saved.eventName || 'Event game'}
        sub={`Round ${saved.round}`}
        value="Resume"
        chevron
        testID="home-event-resume"
        href={{ pathname: '/event-match/[eventId]/[podIndex]', params: { eventId: saved.eventId, podIndex: String(saved.podIndex) } }}
      />
    </Group>
  );
}

const useStyles = makeStyles(({ colors, radius, size, space, type }) => ({
  card: { overflow: 'hidden', borderRadius: radius.md, backgroundColor: colors.bgSurface },
  mosaic: { flexDirection: 'row', gap: 2, height: 92 },
  tile: { flex: 1, minWidth: 0 },
  dim: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: onArt.veil, opacity: 0.2 },
  body: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingTop: space[3], paddingHorizontal: 14, paddingBottom: 14 },
  date: { width: 46, alignItems: 'center' },
  day: { fontFamily: type.displayM.fontFamily, fontSize: 28, lineHeight: 32, color: colors.textPrimary, fontVariant: ['lining-nums'] },
  month: { fontFamily: type.title.fontFamily, fontSize: 12, lineHeight: 14, color: colors.textSecondary },
  main: { flex: 1, minWidth: 0 },
  under: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6, minHeight: size.avatarS },
  // Being played now
  liveHalo: { width: 18, height: 18, borderRadius: 9, marginRight: space[1], alignItems: 'center', justifyContent: 'center', backgroundColor: tint(colors.signalGain, 0.18) },
  live: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.signalGain },
}));
