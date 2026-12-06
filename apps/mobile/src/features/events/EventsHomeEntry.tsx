/**
 * Home's way into events: a banner to resume an event match saved on this
 * device (web's `mtg_active_event_match` pointer) or, failing that, the live
 * event you're playing in; then the Events row, badged while results are
 * still syncing. Also starts the pending-completion retries.
 */
import type { EventResponse } from '@podpal/api-client';
import { legacyColors as colors, legacyFontSizes as fontSizes, legacyRadii as radii, legacySpacing as spacing } from '@podpal/tokens';
import { router, useFocusEffect } from 'expo-router';
import { ChevronRight, Play, Trophy } from 'lucide-react-native';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { CountBadge } from '@/components/display/ListRow';
import { LiveChip } from '@/components/display/LiveChip';
import { startCompletionAutoRetry, usePendingCompletions } from '@/features/events/completion/completionStore';
import { isParticipant, roundsLabel } from '@/features/events/eventLogic';
import { isRecent, type SavedEventMatch } from '@/features/events/match/savedEventMatch';
import { loadSavedEventMatch } from '@/features/events/match/savedEventMatchStore';
import { alpha, eventStyles } from '@/features/events/parts';
import { usePodEvents } from '@/features/events/queries';
import { useAuth } from '@/lib/auth/AuthProvider';

export function EventsHomeEntry() {
  const { player } = useAuth();
  const events = usePodEvents(player?.current_pod_id);
  const completions = usePendingCompletions();
  const [saved, setSaved] = useState<SavedEventMatch | null>(null);

  useEffect(() => startCompletionAutoRetry(), []);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void loadSavedEventMatch().then((s) => active && setSaved(s && isRecent(s, Date.now()) ? s : null));
      return () => {
        active = false;
      };
    }, []),
  );

  const live = (events.data ?? []).find((e) => e.status === 'active' && isParticipant(e, player?.id));

  return (
    <>
      {saved ? (
        <Banner
          icon={<Play color={colors.text} size={18} />}
          title={saved.eventName || 'Event match'}
          meta={`Round ${saved.round}`}
          label="Resume"
          onPress={() =>
            router.push({
              pathname: '/events/[eventId]/match/[podIndex]',
              params: { eventId: saved.eventId, podIndex: String(saved.podIndex) },
            })
          }
        />
      ) : live ? (
        <LiveBanner event={live} />
      ) : null}

      <Pressable
        onPress={() => router.push('/events')}
        accessibilityRole="link"
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      >
        <View style={styles.icon}>
          <Trophy color={colors.primary} size={20} />
        </View>
        <Text style={styles.label}>Events</Text>
        {completions.length > 0 && <CountBadge count={completions.length} />}
        <ChevronRight color={colors.textMuted} size={18} />
      </Pressable>
    </>
  );
}

function LiveBanner({ event }: { event: EventResponse }) {
  return (
    <Banner
      icon={<Trophy color={colors.text} size={18} />}
      title={event.name}
      meta={roundsLabel(event)}
      live
      onPress={() => router.push({ pathname: '/events/[eventId]', params: { eventId: event.id } })}
    />
  );
}

function Banner({
  icon,
  title,
  meta,
  label,
  live,
  onPress,
}: {
  icon: ReactNode;
  title: string;
  meta: string;
  label?: string;
  live?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label ? `${label} ${title}` : title}
      style={({ pressed }) => [styles.banner, pressed && styles.pressed]}
    >
      <View style={styles.bannerIcon}>{icon}</View>
      <View style={eventStyles.grow}>
        <View style={styles.titleRow}>
          <Text style={styles.bannerTitle} numberOfLines={1}>
            {title}
          </Text>
          {live && <LiveChip />}
        </View>
        <Text style={eventStyles.meta}>{meta}</Text>
      </View>
      {label ? <Text style={styles.bannerAction}>{label}</Text> : <ChevronRight color={colors.text} size={18} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 56,
    paddingHorizontal: spacing.lg,
    borderRadius: radii.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  pressed: { opacity: 0.8 },
  icon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: alpha(colors.primary, 0.15),
  },
  label: { flex: 1, color: colors.text, fontSize: fontSizes.md, fontWeight: '600' },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 64,
    paddingHorizontal: spacing.lg,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: alpha(colors.primary, 0.5),
    backgroundColor: alpha(colors.primary, 0.15),
  },
  bannerIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  bannerTitle: { flexShrink: 1, color: colors.text, fontSize: fontSizes.md, fontWeight: '700' },
  bannerAction: { color: colors.text, fontSize: fontSizes.sm, fontWeight: '700' },
});
