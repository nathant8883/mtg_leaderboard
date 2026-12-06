/** Small building blocks shared by the event screens */
import type { EventDraftSet, EventPodAssignment, EventResponse } from '@podpal/api-client';
import { legacyColors as colors, legacyFontSizes as fontSizes, legacyGradients as gradients, legacyRadii as radii, legacySpacing as spacing } from '@podpal/tokens';
import { Image } from 'expo-image';
import { Trophy } from 'lucide-react-native';
import { StyleSheet, Text, View } from 'react-native';

import type { EventStatus } from '@/features/events/eventLogic';

/** A token color at an opacity, for tinted chips and glows */
export function alpha(hex: string, opacity: number): string {
  const value = hex.replace('#', '');
  const r = parseInt(value.slice(0, 2), 16);
  const g = parseInt(value.slice(2, 4), 16);
  const b = parseInt(value.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${opacity})`;
}

export const medalColors = {
  gold: gradients.gold[0],
  silver: gradients.silver[0],
  bronze: gradients.bronze[0],
} as const;

export function rankColor(rank: number): string {
  if (rank === 1) return medalColors.gold;
  if (rank === 2) return medalColors.silver;
  if (rank === 3) return medalColors.bronze;
  return colors.textMuted;
}

const STATUS: Record<EventStatus, { label: string; color: string }> = {
  setup: { label: 'Setup', color: colors.textMuted },
  active: { label: 'Live', color: colors.warning },
  completed: { label: 'Completed', color: colors.success },
  cancelled: { label: 'Cancelled', color: colors.danger },
};

export function StatusChip({ status }: { status: EventStatus }) {
  const { label, color } = STATUS[status];
  return <Chip label={label} color={color} />;
}

const POD_STATUS: Record<EventPodAssignment['match_status'], { label: string; color: string }> = {
  pending: { label: 'Waiting', color: colors.textMuted },
  in_progress: { label: 'Playing', color: colors.warning },
  completed: { label: 'Done', color: colors.success },
};

export function PodStatusChip({ status }: { status: EventPodAssignment['match_status'] }) {
  const { label, color } = POD_STATUS[status];
  return <Chip label={label} color={color} />;
}

export function Chip({ label, color }: { label: string; color: string }) {
  return (
    <View style={[styles.chip, { backgroundColor: alpha(color, 0.15) }]}>
      <Text style={[styles.chipText, { color }]}>{label}</Text>
    </View>
  );
}

/** Set symbols are SVGs drawn in black; tint them for the dark theme */
export function SetIcon({ set, size = 16 }: { set: Pick<EventDraftSet, 'icon_svg_uri' | 'name'>; size?: number }) {
  return (
    <Image
      source={set.icon_svg_uri}
      style={{ width: size, height: size }}
      contentFit="contain"
      tintColor={colors.text}
      accessibilityLabel={set.name}
    />
  );
}

/** The event's logo, its first set's symbol for drafts, or a trophy */
export function EventIcon({
  event,
  size = 40,
}: {
  event: Pick<EventResponse, 'custom_image' | 'event_type' | 'sets' | 'status'>;
  size?: number;
}) {
  const tint = STATUS[event.status].color;
  const box = { width: size, height: size, borderRadius: radii.md };
  if (event.custom_image) {
    return <Image source={event.custom_image} style={[box, styles.bordered]} contentFit="cover" />;
  }
  const set = event.event_type === 'draft' ? event.sets[0] : undefined;
  return (
    <View style={[box, styles.iconBox, { backgroundColor: alpha(tint, 0.15) }]}>
      {set ? <SetIcon set={set} size={size * 0.5} /> : <Trophy color={tint} size={size * 0.5} />}
    </View>
  );
}

export const eventStyles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  grow: { flex: 1, minWidth: 0 },
  name: { color: colors.text, fontSize: fontSizes.md, fontWeight: '600' },
  meta: { color: colors.textMuted, fontSize: fontSizes.sm },
  sectionLabel: { color: colors.textMuted, fontSize: fontSizes.xs, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 },
});

const styles = StyleSheet.create({
  chip: { borderRadius: radii.pill, paddingHorizontal: spacing.sm, paddingVertical: 2 },
  chipText: { fontSize: 10, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.5 },
  iconBox: { alignItems: 'center', justifyContent: 'center' },
  bordered: { borderWidth: 1, borderColor: colors.border },
});
