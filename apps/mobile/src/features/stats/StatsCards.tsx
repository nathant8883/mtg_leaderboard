import type { DashboardStatsResponse } from '@podpal/api-client';
import { MANA_COLORS, type ManaColor } from '@podpal/core';
import { legacyColors as colors, legacyRadii as radii, legacySpacing as spacing } from '@podpal/tokens';
import { ChartBar, Crown, Layers, Scale, Swords, Trophy, TrendingUp, type LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { ColorPips } from '@/components/display/ColorPips';
import { CommanderArt } from '@/components/display/CommanderArt';
import { PlayerAvatar } from '@/components/display/PlayerAvatar';
import { daysSince } from '@/features/stats/format';

const ACCENTS = {
  blue: { fg: '#60A5FA', icon: '#3B82F6', bg: 'rgba(59,130,246,0.2)', border: 'rgba(59,130,246,0.4)' },
  purple: { fg: '#C084FC', icon: '#A855F7', bg: 'rgba(168,85,247,0.2)', border: 'rgba(168,85,247,0.4)' },
  orange: { fg: '#FB923C', icon: '#F97316', bg: 'rgba(249,115,22,0.2)', border: 'rgba(249,115,22,0.4)' },
  yellow: { fg: '#FACC15', icon: '#EAB308', bg: 'rgba(234,179,8,0.2)', border: 'rgba(234,179,8,0.4)' },
  gray: { fg: '#9CA3AF', icon: '#6B7280', bg: 'rgba(107,114,128,0.2)', border: 'rgba(107,114,128,0.4)' },
} as const;
type Accent = keyof typeof ACCENTS;

interface Metric {
  id: string;
  label: string;
  value: string;
  analytic: string;
  analyticLabel: string;
  accent: Accent;
  icon: LucideIcon;
  /** Avatar, commander art or pips in place of the icon */
  leading?: ReactNode;
}

function avatar(name: string, customAvatar: string | null, picture: string | null) {
  return <PlayerAvatar name={name} customAvatar={customAvatar} picture={picture} size={36} />;
}

function buildMetrics(stats: DashboardStatsResponse): Metric[] {
  const lastGameDays = stats.last_game_date ? daysSince(stats.last_game_date) : null;
  const metrics: (Metric | null)[] = [
    {
      id: 'total-games',
      label: 'Total Games',
      value: String(stats.total_games),
      analytic: lastGameDays === null ? '-' : String(lastGameDays),
      analyticLabel: lastGameDays === null ? '' : lastGameDays === 1 ? 'day ago' : 'days ago',
      accent: 'blue',
      icon: Layers,
    },
    {
      id: 'most-games',
      label: 'Most Games',
      value: stats.most_games_player?.player_name ?? '-',
      analytic: stats.most_games_player ? String(stats.most_games_player.games_played) : '-',
      analyticLabel: 'played',
      accent: 'purple',
      icon: Trophy,
      leading:
        stats.most_games_player &&
        avatar(
          stats.most_games_player.player_name,
          stats.most_games_player.player_custom_avatar,
          stats.most_games_player.player_picture,
        ),
    },
    {
      id: 'most-played',
      label: 'Most Played',
      value: stats.most_played_deck?.deck_name ?? '-',
      analytic: stats.most_played_deck ? String(stats.most_played_deck.games_played) : '-',
      analyticLabel: 'games',
      accent: 'orange',
      icon: Swords,
      leading: stats.most_played_deck?.commander_image_url ? (
        <CommanderArt
          uri={stats.most_played_deck.commander_image_url}
          deckColors={[]}
          width={36}
          border={0}
          round
        />
      ) : undefined,
    },
    {
      id: 'popular-color',
      label: 'Popular Color',
      value: stats.most_popular_color
        ? (MANA_COLORS[stats.most_popular_color.color as ManaColor]?.name ?? stats.most_popular_color.color)
        : '-',
      analytic: stats.most_popular_color ? `${stats.most_popular_color.percentage}%` : '-',
      analyticLabel: 'of decks',
      accent: 'yellow',
      icon: Layers,
      leading: stats.most_popular_color && <ColorPips colors={[stats.most_popular_color.color]} size={24} />,
    },
    {
      id: 'top-identity',
      label: 'Top Identity',
      value: stats.most_popular_identity?.name ?? '-',
      analytic: stats.most_popular_identity ? String(stats.most_popular_identity.count) : '-',
      analyticLabel: 'decks',
      accent: 'gray',
      icon: Layers,
      leading: stats.most_popular_identity && <ColorPips colors={stats.most_popular_identity.colors} size={14} />,
    },
    stats.elo_leader && {
      id: 'elo-leader',
      label: 'Elo Leader',
      value: stats.elo_leader.player_name,
      analytic: String(stats.elo_leader.elo),
      analyticLabel: 'rating',
      accent: 'purple',
      icon: Trophy,
      leading: avatar(stats.elo_leader.player_name, stats.elo_leader.custom_avatar, stats.elo_leader.picture),
    },
    stats.rising_star && {
      id: 'rising-star',
      label: 'Rising Star',
      value: stats.rising_star.player.player_name,
      analytic: `+${stats.rising_star.elo_gain}`,
      analyticLabel: 'Elo gain',
      accent: 'orange',
      icon: TrendingUp,
      leading: avatar(
        stats.rising_star.player.player_name,
        stats.rising_star.player.custom_avatar,
        stats.rising_star.player.picture,
      ),
    },
    stats.pod_balance && stats.pod_balance.score > 0
      ? {
          id: 'pod-balance',
          label: 'Pod Balance',
          value: stats.pod_balance.status,
          analytic: `${stats.pod_balance.score}%`,
          analyticLabel: 'parity',
          accent: stats.pod_balance.status === 'Healthy' ? 'blue' : stats.pod_balance.status === 'Uneven' ? 'orange' : 'purple',
          icon: stats.pod_balance.status === 'Healthy' ? Scale : stats.pod_balance.status === 'Uneven' ? ChartBar : Crown,
        }
      : null,
  ];
  return metrics.filter((m): m is Metric => !!m);
}

/** Horizontally scrolling metric pills, as on web's dashboard carousel */
export function StatsCards({ stats }: { stats: DashboardStatsResponse }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.track}
      style={styles.scroller}
    >
      {buildMetrics(stats).map((metric) => (
        <MetricPill key={metric.id} metric={metric} />
      ))}
    </ScrollView>
  );
}

function MetricPill({ metric }: { metric: Metric }) {
  const accent = ACCENTS[metric.accent];
  const Icon = metric.icon;
  return (
    <View style={[styles.pill, { borderColor: accent.border }]}>
      <View style={styles.primary}>
        {metric.leading ?? (
          <View style={[styles.iconCircle, { backgroundColor: accent.bg }]}>
            <Icon color={accent.icon} size={20} strokeWidth={1.5} />
          </View>
        )}
        <View>
          <Text style={styles.label}>{metric.label}</Text>
          <Text style={styles.value} numberOfLines={1}>
            {metric.value}
          </Text>
        </View>
      </View>
      <View style={[styles.analytic, { backgroundColor: accent.bg }]}>
        <Text style={[styles.analyticValue, { color: accent.fg }]}>{metric.analytic}</Text>
        {!!metric.analyticLabel && <Text style={styles.analyticLabel}>{metric.analyticLabel}</Text>}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // Bleed to the screen edges so pills scroll under the gutter
  scroller: { marginHorizontal: -spacing.lg },
  track: { gap: spacing.md, paddingHorizontal: spacing.lg },
  pill: {
    flexDirection: 'row',
    borderWidth: 1,
    borderRadius: radii.lg + 4,
    overflow: 'hidden',
    backgroundColor: 'rgba(31,41,55,0.9)',
  },
  primary: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  iconCircle: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  label: { color: colors.textFaint, fontSize: 10, textTransform: 'uppercase', letterSpacing: 0.5 },
  value: { color: colors.text, fontSize: 14, fontWeight: '600', maxWidth: 160 },
  analytic: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    borderLeftWidth: 1,
    borderLeftColor: 'rgba(55,65,81,0.5)',
    minWidth: 64,
  },
  analyticValue: { fontSize: 18, fontWeight: '700' },
  analyticLabel: { color: colors.textFaint, fontSize: 10 },
});
