import type { GameNightResponse } from '@podpal/api-client';
import { eventPlayerPhoto, nightCardLine, nightStrip, nightWhen, RSVP_LABELS, rsvpGroups, showsStory } from '@podpal/core';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { makeStyles, useTheme } from '@/theme';
import { Art, AvatarStack, Chip, elevationStyle, Icon, LiveDot, Press, Text } from '@/ui';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export interface NightCardProps {
  night: GameNightResponse;
  /** The signed-in player, for the accent ring on their own face. */
  myId?: string | null;
  style?: StyleProp<ViewStyle>;
}

/**
 * A game night as a card: the date block, the title, the hours, and who is going. Once it is over
 * and has games, the winners' strip of art across the top and its winner. A night on now carries
 * the live mark; one still to come shows the player's own answer.
 */
export function NightCard({ night, myId, style }: NightCardProps) {
  const styles = useStyles();
  const { name: theme, colors } = useTheme();
  const start = new Date(night.starts_at);
  const when = nightWhen(night);
  const going = rsvpGroups(night.rsvps).going;
  const ahead = night.status === 'upcoming' || night.status === 'live';
  const cancelled = night.status === 'cancelled';
  const games = night.game_count;
  const story = showsStory(night) && night.winners.length > 0;
  const winner = nightCardLine(night);

  const said = [
    night.title,
    night.status === 'live' ? 'Live' : null,
    `${when.day}, ${when.range}`,
    cancelled ? 'Cancelled' : ahead ? `${going.length} going` : story ? winner.line : `${games} ${games === 1 ? 'game' : 'games'}`,
    ahead && night.my_rsvp ? `You: ${RSVP_LABELS[night.my_rsvp]}` : null,
  ]
    .filter(Boolean)
    .join(', ');

  if (story) {
    return (
      <Press
        href={{ pathname: '/events/nights/[nightId]', params: { nightId: night.id } }}
        label={said}
        scale={0.98}
        style={[styles.storyCard, elevationStyle(theme, 1), style]}
        pressedStyle={styles.pressed}
      >
        <View style={styles.strip}>
          {nightStrip(night).map((src, index) => (
            <Art key={index} src={src} position={{ top: '22%', left: '50%' }} style={styles.slice} />
          ))}
        </View>
        <View style={styles.storyBody}>
          <View style={styles.date}>
            <Text style={styles.day}>{start.getDate()}</Text>
            <Text style={styles.month}>{MONTHS[start.getMonth()]}</Text>
          </View>
          <View style={styles.main}>
            <Text variant="displayS" numberOfLines={1}>
              {night.title}
            </Text>
            <View style={styles.winner}>
              {winner.winner ? <Icon name="crown" size={15} color={colors.accent} /> : null}
              <Text variant="bodyS" color="textSecondary" numberOfLines={1} style={styles.shrink}>
                {winner.line}
              </Text>
            </View>
          </View>
        </View>
      </Press>
    );
  }

  return (
    <Press
      href={{ pathname: '/events/nights/[nightId]', params: { nightId: night.id } }}
      label={said}
      scale={0.98}
      style={[styles.card, elevationStyle(theme, 1), style]}
      pressedStyle={styles.pressed}
    >
      <View style={styles.date}>
        <Text style={styles.day}>{start.getDate()}</Text>
        <Text style={styles.month}>{MONTHS[start.getMonth()]}</Text>
      </View>
      <View style={styles.main}>
        <Text variant="displayS" numberOfLines={1}>
          {night.title}
        </Text>
        <Text variant="bodyS" color="textSecondary" numberOfLines={1} tabular>
          {when.range}
        </Text>
        {cancelled ? (
          <Text variant="bodyS" color="textTertiary" style={styles.under}>
            Cancelled
          </Text>
        ) : ahead ? (
          going.length > 0 ? (
            <AvatarStack
              style={styles.under}
              max={5}
              people={going.map((rsvp, index) => ({
                key: rsvp.player_id ?? rsvp.discord_user_id ?? String(index),
                name: rsvp.display_name,
                src: eventPlayerPhoto(rsvp.avatar),
                me: !!myId && rsvp.player_id === myId,
              }))}
            />
          ) : null
        ) : (
          <Text variant="bodyS" color="textSecondary" style={styles.under} tabular>
            {games} {games === 1 ? 'game' : 'games'}
          </Text>
        )}
      </View>
      {night.status === 'live' ? (
        <LiveDot />
      ) : ahead && night.my_rsvp ? (
        <Chip on={night.my_rsvp === 'going'}>{RSVP_LABELS[night.my_rsvp]}</Chip>
      ) : null}
    </Press>
  );
}

const useStyles = makeStyles(({ colors, radius, space, type }) => ({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 14,
    paddingHorizontal: 14,
    borderRadius: radius.md,
    backgroundColor: colors.bgSurface,
  },
  pressed: { backgroundColor: colors.bgRaised },
  date: { width: 46, alignItems: 'center', flexShrink: 0 },
  day: { fontFamily: type.displayM.fontFamily, fontSize: 28, lineHeight: 32, color: colors.textPrimary, fontVariant: ['lining-nums'] },
  month: { fontFamily: type.title.fontFamily, fontSize: 12, lineHeight: 14, color: colors.textSecondary },
  main: { flex: 1, minWidth: 0, gap: 2 },
  under: { marginTop: space[1] },
  storyCard: { borderRadius: radius.md, backgroundColor: colors.bgSurface, overflow: 'hidden' },
  strip: { flexDirection: 'row', gap: 2, height: 92, backgroundColor: colors.bgCanvas },
  slice: { flex: 1 },
  storyBody: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14 },
  winner: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: space[1] },
  shrink: { flexShrink: 1 },
}));
