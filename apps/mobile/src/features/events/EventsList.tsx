/** Active, upcoming and past events of the current pod (port of web's EventsList) */
import type { EventResponse } from '@podpal/api-client';
import { legacySpacing as spacing } from '@podpal/tokens';
import { router, Stack } from 'expo-router';
import { Plus } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ErrorState, Section } from '@/components/display/Section';
import { EmptyState, Loading } from '@/components/ui';
import { eventKindLabel, formatEventDate, groupEvents, roundsLabel } from '@/features/events/eventLogic';
import { EventIcon, eventStyles, StatusChip } from '@/features/events/parts';
import { usePodEvents } from '@/features/events/queries';
import { FormScroll, HeaderIconButton } from '@/features/manage/parts';
import { usePullToRefresh } from '@/features/stats/usePullToRefresh';
import { useAuth } from '@/lib/auth/AuthProvider';

export function openEvent(eventId: string) {
  router.push({ pathname: '/events/[eventId]', params: { eventId } });
}

export function EventsList() {
  const { player } = useAuth();
  const podId = player?.current_pod_id;
  const events = usePodEvents(podId);
  const { refreshing, onRefresh } = usePullToRefresh([events]);

  return (
    <>
      <Stack.Screen
        options={{
          title: 'Events',
          headerRight: podId ? () => <HeaderIconButton icon={Plus} label="New Event" onPress={() => router.push('/events/new')} /> : undefined,
        }}
      />
      {!podId ? (
        <EmptyState title="Join or create a pod to run events" />
      ) : events.isPending ? (
        <Loading />
      ) : events.isError ? (
        <ErrorState onRetry={() => void events.refetch()} />
      ) : events.data.length === 0 ? (
        <FormScroll refreshing={refreshing} onRefresh={onRefresh}>
          <EmptyState title="No events yet" />
        </FormScroll>
      ) : (
        <FormScroll refreshing={refreshing} onRefresh={onRefresh}>
          <Groups events={events.data} />
        </FormScroll>
      )}
    </>
  );
}

function Groups({ events }: { events: EventResponse[] }) {
  const { active, upcoming, past } = groupEvents(events);
  return (
    <>
      {active.length > 0 && <EventGroup title="Live" events={active} />}
      {upcoming.length > 0 && <EventGroup title="Upcoming" events={upcoming} />}
      {past.length > 0 && <EventGroup title="Past" events={past} />}
    </>
  );
}

function EventGroup({ title, events }: { title: string; events: EventResponse[] }) {
  return (
    <Section title={title}>
      {events.map((event) => (
        <EventRow key={event.id} event={event} />
      ))}
    </Section>
  );
}

export function EventRow({ event }: { event: EventResponse }) {
  return (
    <Pressable
      onPress={() => openEvent(event.id)}
      accessibilityRole="button"
      style={({ pressed }) => [eventStyles.row, styles.row, pressed && styles.pressed]}
    >
      <EventIcon event={event} />
      <View style={eventStyles.grow}>
        <View style={styles.titleRow}>
          <Text style={[eventStyles.name, styles.shrink]} numberOfLines={1}>
            {event.name}
          </Text>
          <StatusChip status={event.status} />
        </View>
        <Text style={eventStyles.meta} numberOfLines={1}>
          {[`${event.player_count} players`, roundsLabel(event), eventKindLabel(event), formatEventDate(event.event_date)].join(' · ')}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 56 },
  pressed: { opacity: 0.7 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  shrink: { flexShrink: 1 },
});
