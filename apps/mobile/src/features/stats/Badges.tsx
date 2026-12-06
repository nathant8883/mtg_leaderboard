import type { EventPlacement, SeasonAwardWithPod } from '@podpal/api-client';
import { getSeasonBadgeStyle, seasonName, seasonShortName, sortBadges } from '@podpal/core';
import { legacyColors as colors, legacyRadii as radii, legacySpacing as spacing } from '@podpal/tokens';
import { Image } from 'expo-image';
import { Trophy } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ColorPips } from '@/components/display/ColorPips';
import { Sheet } from '@/components/display/Sheet';
import { formatShortDate, ordinal } from '@/features/stats/format';

const MEDAL = 48;

const PLACEMENTS = {
  1: { color: '#FFD700', glow: 'rgba(255, 215, 0, 0.5)', emoji: '🥇' },
  2: { color: '#C0C0C0', glow: 'rgba(192, 192, 192, 0.4)', emoji: '🥈' },
  3: { color: '#CD7F32', glow: 'rgba(205, 127, 50, 0.4)', emoji: '🥉' },
} as const;

/** Season award medals and event podium medals; tap one for its details */
export function Badges({
  awards,
  placements,
  showPod,
}: {
  awards: SeasonAwardWithPod[];
  placements: EventPlacement[];
  showPod: boolean;
}) {
  const [award, setAward] = useState<SeasonAwardWithPod | null>(null);
  const [event, setEvent] = useState<EventPlacement | null>(null);
  const podiums = placements.filter((p) => p.placement >= 1 && p.placement <= 3);

  return (
    <>
      <View style={styles.grid}>
        {sortBadges(awards).map((a) => {
          const style = getSeasonBadgeStyle(a);
          return (
            <Pressable
              key={a.id}
              onPress={() => setAward(a)}
              accessibilityRole="button"
              accessibilityLabel={`${seasonName(a.season)} ${style.label}`}
            >
              <AwardMedal award={a} />
              <Corner color={style.color} label={a.season === 0 ? 'F' : `S${a.season}`} />
            </Pressable>
          );
        })}
        {podiums.map((p) => {
          const config = PLACEMENTS[p.placement as 1 | 2 | 3];
          return (
            <Pressable
              key={`${p.event_id}-${p.placement}`}
              onPress={() => setEvent(p)}
              accessibilityRole="button"
              accessibilityLabel={`${ordinal(p.placement)} Place, ${p.event_name}`}
            >
              <EventMedal placement={p} />
              <Corner color={config.color} label={String(p.placement)} />
            </Pressable>
          );
        })}
      </View>

      {award && <AwardSheet award={award} showPod={showPod} onClose={() => setAward(null)} />}
      {event && <EventSheet placement={event} onClose={() => setEvent(null)} />}
    </>
  );
}

function Medal({ color, glow, children }: { color: string; glow: string; children: ReactNode }) {
  return <View style={[styles.medal, { borderColor: color, boxShadow: `0 0 10px ${glow}` }]}>{children}</View>;
}

function AwardMedal({ award }: { award: SeasonAwardWithPod }) {
  const style = getSeasonBadgeStyle(award);
  return (
    <Medal color={style.color} glow={style.glow}>
      {award.award_type === 'deck_placement' && award.commander_image_url ? (
        <Image source={award.commander_image_url} style={StyleSheet.absoluteFill} contentFit="cover" />
      ) : (
        <Text style={styles.medalEmoji}>{style.emoji}</Text>
      )}
    </Medal>
  );
}

function EventMedal({ placement }: { placement: EventPlacement }) {
  const config = PLACEMENTS[placement.placement as 1 | 2 | 3];
  return (
    <Medal color={config.color} glow={config.glow}>
      {placement.custom_image ? (
        <Image source={placement.custom_image} style={StyleSheet.absoluteFill} contentFit="cover" />
      ) : placement.event_type === 'draft' && placement.set_icon_svg_uri ? (
        <Image source={placement.set_icon_svg_uri} style={styles.setIcon} contentFit="contain" tintColor={colors.text} />
      ) : (
        <Trophy color={config.color} size={22} />
      )}
    </Medal>
  );
}

function Corner({ color, label }: { color: string; label: string }) {
  return (
    <View style={[styles.corner, { backgroundColor: color }]}>
      <Text style={styles.cornerText}>{label}</Text>
    </View>
  );
}

function AwardSheet({ award, showPod, onClose }: { award: SeasonAwardWithPod; showPod: boolean; onClose: () => void }) {
  const style = getSeasonBadgeStyle(award);
  const wins = award.stats.wins ?? 0;
  const games = award.stats.games_played ?? 0;
  return (
    <Sheet visible onClose={onClose} title={`${style.emoji} ${style.label} · ${seasonShortName(award.season)}`}>
      <View style={styles.subject}>
        <AwardMedal award={award} />
        <View style={styles.subjectInfo}>
          <Text style={styles.subjectName} numberOfLines={1}>
            {award.deck_name ?? award.player_name}
          </Text>
          {award.commander && (
            <Text style={styles.muted} numberOfLines={1}>
              {award.commander}
            </Text>
          )}
          {award.colors.length > 0 && <ColorPips colors={award.colors} />}
          {showPod && award.pod_name && <Text style={styles.faint}>{award.pod_name}</Text>}
        </View>
      </View>
      <View style={styles.statRow}>
        {award.award_type === 'peak_elo' ? (
          <Stat value={String(award.stats.peak_elo ?? '-')} label="Peak Elo" color={style.color} />
        ) : (
          <Stat value={`#${award.placement}`} label="Finish" color={style.color} />
        )}
        <Stat value={`${wins}-${games - wins}`} label="Record" />
        {award.award_type === 'deck_placement' ? (
          <Stat value={`${award.stats.win_rate ?? 0}%`} label="Win Rate" color={colors.primary} />
        ) : (
          <Stat value={String(award.stats.elo ?? '-')} label="Final Elo" color={colors.primary} />
        )}
      </View>
    </Sheet>
  );
}

function EventSheet({ placement, onClose }: { placement: EventPlacement; onClose: () => void }) {
  const config = PLACEMENTS[placement.placement as 1 | 2 | 3];
  return (
    <Sheet visible onClose={onClose} title={`${config.emoji} ${ordinal(placement.placement)} Place`}>
      <View style={styles.subject}>
        <EventMedal placement={placement} />
        <View style={styles.subjectInfo}>
          <Text style={styles.subjectName}>{placement.event_name}</Text>
          <Text style={[styles.muted, styles.capitalize]}>{placement.event_type}</Text>
          {placement.event_date && <Text style={styles.faint}>{formatShortDate(placement.event_date)}</Text>}
        </View>
      </View>
      <View style={styles.statRow}>
        <Stat value={String(placement.total_points)} label="Points" color={colors.primary} />
      </View>
    </Sheet>
  );
}

function Stat({ value, label, color = colors.text }: { value: string; label: string; color?: string }) {
  return (
    <View style={styles.stat}>
      <Text style={[styles.statValue, { color }]}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  medal: {
    width: MEDAL,
    height: MEDAL,
    borderRadius: MEDAL / 2,
    borderWidth: 3,
    overflow: 'hidden',
    backgroundColor: colors.surfaceRaised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  medalEmoji: { fontSize: MEDAL * 0.45 },
  setIcon: { width: 24, height: 24 },
  corner: {
    position: 'absolute',
    bottom: -2,
    right: -4,
    minWidth: 20,
    height: 20,
    paddingHorizontal: 4,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cornerText: { color: colors.surface, fontSize: 10, fontWeight: '800' },
  subject: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radii.md,
    backgroundColor: colors.background,
  },
  subjectInfo: { flex: 1, minWidth: 0, gap: 3 },
  subjectName: { color: colors.text, fontSize: 16, fontWeight: '600' },
  muted: { color: colors.textMuted, fontSize: 14 },
  faint: { color: colors.textMuted, fontSize: 12 },
  capitalize: { textTransform: 'capitalize' },
  statRow: { flexDirection: 'row', gap: spacing.md },
  stat: { flex: 1, alignItems: 'center', padding: spacing.md, borderRadius: radii.md, backgroundColor: colors.background },
  statValue: { fontSize: 18, fontWeight: '700' },
  statLabel: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
});
