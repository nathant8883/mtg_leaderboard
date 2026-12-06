import type { GamesTogetherPartner, GamesTogetherResponse } from '@podpal/api-client';
import { podDynamicsGetGamesTogetherStatsOptions, podDynamicsGetHeadToHeadMatchupsOptions } from '@podpal/api-client/query';
import { getWinRateTier, TIERS } from '@podpal/core';
import { legacyColors as colors, legacyRadii as radii, legacySpacing as spacing } from '@podpal/tokens';
import { useQuery } from '@tanstack/react-query';
import { Heart, Skull, type LucideIcon } from 'lucide-react-native';
import { StyleSheet, Text, View } from 'react-native';

import { PlayerAvatar } from '@/components/display/PlayerAvatar';
import { Section } from '@/components/display/Section';

import { MatchupMatrix } from './MatchupMatrix';
import { ListHeader, TabState, TONE_COLORS } from './parts';

export function RelationshipsTab({ playerId, season }: { playerId: string; season: string }) {
  const matchups = useQuery(podDynamicsGetHeadToHeadMatchupsOptions({ query: { season } }));
  const together = useQuery(podDynamicsGetGamesTogetherStatsOptions({ query: { player_id: playerId, season } }));
  const hasMatchups = (matchups.data?.players.length ?? 0) > 0;
  const hasPartners = (together.data?.partners.length ?? 0) > 0;

  return (
    <TabState
      pending={matchups.isPending || together.isPending}
      error={matchups.isError || together.isError}
      onRetry={() => {
        void matchups.refetch();
        void together.refetch();
      }}
      empty={!hasMatchups && !hasPartners}
      emptyTitle="No games yet"
    >
      {() => (
        <>
          {hasMatchups && matchups.data && (
            <Section title="Head-to-Head">
              <MatchupMatrix data={matchups.data} currentPlayerId={playerId} />
            </Section>
          )}
          {hasPartners && together.data && (
            <Section title="Your Opponents">
              <Opponents data={together.data} />
            </Section>
          )}
        </>
      )}
    </TabState>
  );
}

const RATE_W = 52;
const RECORD_W = 56;

function Opponents({ data }: { data: GamesTogetherResponse }) {
  const sorted = [...data.partners].sort((a, b) => b.my_win_rate - a.my_win_rate);
  return (
    <View style={styles.list}>
      <View style={styles.highlights}>
        <Highlight title="Best Partner" icon={Heart} color={TONE_COLORS.good} partner={data.best_partner} />
        <Highlight title="Nemesis" icon={Skull} color={TONE_COLORS.bad} partner={data.nemesis} />
      </View>
      <ListHeader
        columns={[
          { label: 'Win %', width: RATE_W },
          { label: 'W–L', width: RECORD_W },
        ]}
      />
      {sorted.map((partner) => (
        <View key={partner.player_id} style={styles.row}>
          <PlayerAvatar name={partner.player_name} picture={partner.avatar} size={32} />
          <View style={styles.flex}>
            <Text style={styles.name} numberOfLines={1}>
              {partner.player_name}
            </Text>
            <Text style={styles.sub}>{partner.games_together}g</Text>
          </View>
          <Text style={[styles.rate, { width: RATE_W, color: TIERS[getWinRateTier(partner.my_win_rate)].color }]}>
            {partner.my_win_rate.toFixed(0)}%
          </Text>
          <Text style={[styles.record, { width: RECORD_W }]}>
            {partner.my_wins}–{partner.their_wins}
          </Text>
        </View>
      ))}
    </View>
  );
}

function Highlight({
  title,
  icon: Icon,
  color,
  partner,
}: {
  title: string;
  icon: LucideIcon;
  color: string;
  partner: GamesTogetherPartner | null;
}) {
  return (
    <View style={styles.highlight}>
      <View style={styles.highlightTitle}>
        <Icon color={color} size={14} />
        <Text style={styles.highlightLabel}>{title}</Text>
      </View>
      {partner ? (
        <>
          <Text style={[styles.highlightName, { color }]} numberOfLines={1}>
            {partner.player_name}
          </Text>
          <Text style={styles.highlightRate}>{partner.my_win_rate.toFixed(0)}%</Text>
          <Text style={styles.sub}>{partner.games_together}g</Text>
        </>
      ) : (
        <Text style={styles.sub}>—</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  list: { gap: spacing.sm },
  highlights: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.xs },
  highlight: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
    padding: spacing.md,
    borderRadius: radii.md,
    backgroundColor: colors.background,
  },
  highlightTitle: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  highlightLabel: { color: colors.textMuted, fontSize: 12 },
  highlightName: { fontSize: 16, fontWeight: '700' },
  highlightRate: { color: colors.text, fontSize: 22, fontWeight: '700' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.sm,
    paddingRight: spacing.md,
    borderRadius: radii.md,
    backgroundColor: colors.background,
  },
  name: { color: colors.text, fontSize: 14, fontWeight: '600' },
  sub: { color: colors.textMuted, fontSize: 12 },
  rate: { fontSize: 15, fontWeight: '700', textAlign: 'right' },
  record: { color: colors.textMuted, fontSize: 12, textAlign: 'right', fontVariant: ['tabular-nums'] },
});
