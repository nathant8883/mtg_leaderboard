import type { EliminationPlayerStats, EliminationStatsResponse, HuntingPair } from '@podpal/api-client';
import { podDynamicsGetEliminationStatsOptions } from '@podpal/api-client/query';
import { legacyColors as colors, legacyGradients as gradients, legacyRadii as radii, legacySpacing as spacing } from '@podpal/tokens';
import { useQuery } from '@tanstack/react-query';
import { Crown, Flag, Skull, Snowflake, Swords } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { PlayerAvatar } from '@/components/display/PlayerAvatar';
import { Section } from '@/components/display/Section';
import { Sheet } from '@/components/display/Sheet';

import { LegendRow, ListHeader, StatTile, TabState, TileRow, TONE_COLORS } from './parts';
import { firstName, scoopLabel } from './shape';

type Archetype = EliminationPlayerStats['archetype'];

const ARCHETYPES: Record<Archetype, { color: string; icon: string; rule: string }> = {
  Assassin: { color: '#FF4444', icon: '🗡️', rule: 'Highest kill rate in losses' },
  Kingmaker: { color: '#FFD700', icon: '👑', rule: 'High kills, below-average win rate' },
  Warlord: { color: '#C0392B', icon: '⚔️', rule: 'Most kills and wins' },
  Berserker: { color: '#FF6B35', icon: '🔥', rule: 'First blood most often' },
  Target: { color: '#FF69B4', icon: '🎯', rule: 'First eliminated most often' },
  Survivor: { color: '#33D9B2', icon: '🛡️', rule: 'Best placement, few kills' },
  'Table Flipper': { color: '#9B59B6', icon: '🪑', rule: 'Highest scoop rate' },
};

const RANK_COLORS = [gradients.gold[0], gradients.silver[0], gradients.bronze[0]];

export function CombatTab({ season }: { season: string }) {
  const stats = useQuery(podDynamicsGetEliminationStatsOptions({ query: { season } }));
  return (
    <TabState
      pending={stats.isPending}
      error={stats.isError}
      onRetry={() => void stats.refetch()}
      empty={!stats.data || stats.data.total_games_with_elimination_data === 0}
      emptyTitle="No eliminations recorded yet"
    >
      {() => stats.data && <Combat data={stats.data} />}
    </TabState>
  );
}

function Combat({ data }: { data: EliminationStatsResponse }) {
  const [archetypeInfo, setArchetypeInfo] = useState(false);
  const killers = data.kill_leaders
    .filter((p) => p.total_kills > 0)
    .sort((a, b) => b.total_kills - a.total_kills)
    .slice(0, 10);
  const scoopers = data.scoop_leaders
    .filter((p) => p.times_scooped > 0 || p.total_deaths > 0)
    .sort((a, b) => b.scoop_rate - a.scoop_rate)
    .slice(0, 8);
  const hasScoops = data.scoop_leaders.some((p) => p.times_scooped > 0);

  return (
    <>
      <TileRow>
        <StatTile label="Pod Kills" icon={Skull} iconColor={TONE_COLORS.bad} value={data.total_kills} />
        <StatTile label="Pod Scoops" icon={Flag} iconColor={colors.primary} value={data.total_scoops} />
        <StatTile label="Kills/Game" icon={Swords} iconColor={TONE_COLORS.warn} value={data.avg_kills_per_game} />
      </TileRow>

      {killers.length > 0 && (
        <Section title="Kill Leaders" action="Archetypes" onAction={() => setArchetypeInfo(true)}>
          <ListHeader
            columns={[
              { label: '/Game', width: 44 },
              { label: 'In L', width: 36 },
              { label: 'Kills', width: 40 },
            ]}
          />
          {killers.map((player, index) => (
            <KillRow key={player.player_id} player={player} rank={index} />
          ))}
        </Section>
      )}

      {hasScoops && (
        <Section title="Scoops">
          <ListHeader columns={[{ label: 'Scoops', width: 64 }]} />
          {scoopers.map((player) => (
            <ScoopRow key={player.player_id} player={player} />
          ))}
        </Section>
      )}

      {data.hunting_pairs.length > 0 && (
        <Section title="Hunting Grounds">
          {data.hunting_pairs.map((pair) => (
            <HuntingRow key={`${pair.hunter_id}-${pair.prey_id}`} pair={pair} />
          ))}
        </Section>
      )}

      <Sheet visible={archetypeInfo} onClose={() => setArchetypeInfo(false)} title="Archetypes">
        {(Object.keys(ARCHETYPES) as Archetype[]).map((name) => {
          const a = ARCHETYPES[name];
          return (
            <LegendRow
              key={name}
              color={a.color}
              icon={<Text style={styles.emoji}>{a.icon}</Text>}
              title={name}
              detail={a.rule}
            />
          );
        })}
      </Sheet>
    </>
  );
}

function KillRow({ player, rank }: { player: EliminationPlayerStats; rank: number }) {
  const archetype = ARCHETYPES[player.archetype];
  const top = rank < 3;
  return (
    <View
      style={[
        styles.killRow,
        top && { backgroundImage: `linear-gradient(135deg, ${archetype.color}1F 0%, ${colors.background} 60%)` },
      ]}
    >
      <View style={[styles.accent, { backgroundColor: archetype.color, opacity: top ? 1 : 0.5 }]} />
      <View style={styles.rank}>
        {rank === 0 ? (
          <Crown color={RANK_COLORS[0]} size={16} />
        ) : (
          <Text style={[styles.rankText, { color: RANK_COLORS[rank] ?? colors.textFaint }]}>{rank + 1}</Text>
        )}
      </View>
      <PlayerAvatar name={player.player_name} picture={player.avatar} size={top ? 40 : 32} />
      <View style={styles.flex}>
        <Text style={styles.name} numberOfLines={1}>
          {player.player_name}
        </Text>
        <View style={[styles.archetype, { backgroundColor: `${archetype.color}1F` }]}>
          <Text style={styles.archetypeIcon}>{archetype.icon}</Text>
          <Text style={[styles.archetypeLabel, { color: archetype.color }]}>{player.archetype}</Text>
        </View>
      </View>
      <Text style={[styles.num, { width: 44 }]}>{player.kill_rate.toFixed(1)}</Text>
      <Text style={[styles.num, { width: 36 }]}>{player.kills_in_losses}</Text>
      <Text style={[styles.kills, { width: 40, fontSize: top ? 24 : 20 }]}>{player.total_kills}</Text>
    </View>
  );
}

function ScoopRow({ player }: { player: EliminationPlayerStats }) {
  const { label, tone } = scoopLabel(player.scoop_rate);
  return (
    <View style={styles.row}>
      {player.scoop_rate >= 30 && <Snowflake color={colors.primary} size={14} />}
      <PlayerAvatar name={player.player_name} picture={player.avatar} size={36} />
      <View style={styles.flex}>
        <Text style={styles.name} numberOfLines={1}>
          {player.player_name}
        </Text>
        <Text style={[styles.sub, { color: TONE_COLORS[tone] }]}>{label}</Text>
      </View>
      <View style={styles.scoopValue}>
        <Text style={styles.rate}>{player.scoop_rate.toFixed(0)}%</Text>
        <Text style={styles.sub}>
          {player.times_scooped}/{player.total_deaths}
        </Text>
      </View>
    </View>
  );
}

function HuntingRow({ pair }: { pair: HuntingPair }) {
  const arch = pair.label === 'Arch-Nemesis';
  const labelColor = arch ? '#FF4444' : '#FF8C00';
  return (
    <View style={styles.hunt}>
      {pair.label && (
        <View style={[styles.huntBadge, { backgroundColor: `${labelColor}26` }]}>
          <Text style={[styles.huntBadgeText, { color: labelColor }]}>{pair.label}</Text>
        </View>
      )}
      <View style={styles.huntBody}>
        <View style={styles.huntSide}>
          <PlayerAvatar name={pair.hunter_name} picture={pair.hunter_avatar} size={36} style={styles.hunter} />
          <View style={styles.flex}>
            <Text style={styles.name} numberOfLines={1}>
              {firstName(pair.hunter_name)}
            </Text>
            <Text style={[styles.sub, { color: TONE_COLORS.bad }]}>Hunter</Text>
          </View>
        </View>
        <View style={styles.ratio}>
          <Text style={styles.ratioText}>{pair.kill_ratio}:1</Text>
          <Text style={styles.sub}>
            {pair.hunter_kills}–{pair.prey_kills}
          </Text>
        </View>
        <View style={[styles.huntSide, styles.preySide]}>
          <View style={[styles.flex, styles.alignEnd]}>
            <Text style={[styles.name, styles.prey]} numberOfLines={1}>
              {firstName(pair.prey_name)}
            </Text>
            <Text style={styles.sub}>Prey</Text>
          </View>
          <PlayerAvatar name={pair.prey_name} picture={pair.prey_avatar} size={36} style={styles.preyAvatar} />
        </View>
      </View>
      <Text style={styles.huntGames}>{pair.games_together}g together</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  alignEnd: { alignItems: 'flex-end' },
  emoji: { fontSize: 18 },
  killRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
    paddingRight: spacing.md,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: colors.background,
  },
  accent: { alignSelf: 'stretch', width: 4, marginVertical: -spacing.sm },
  rank: { width: 20, alignItems: 'center' },
  rankText: { fontSize: 13, fontWeight: '700' },
  name: { color: colors.text, fontSize: 14, fontWeight: '600' },
  sub: { color: colors.textMuted, fontSize: 12 },
  archetype: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    marginTop: 2,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  archetypeIcon: { fontSize: 10 },
  archetypeLabel: { fontSize: 10, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 },
  num: { color: colors.textMuted, fontSize: 12, textAlign: 'right', fontVariant: ['tabular-nums'] },
  kills: { color: colors.text, fontWeight: '700', textAlign: 'right' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radii.md,
    backgroundColor: colors.background,
  },
  scoopValue: { width: 64, alignItems: 'flex-end' },
  rate: { color: colors.text, fontSize: 17, fontWeight: '700' },
  hunt: {
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
  },
  huntBadge: { alignSelf: 'flex-start', paddingHorizontal: spacing.sm, paddingVertical: 2, borderRadius: radii.pill },
  huntBadgeText: { fontSize: 10, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 },
  huntBody: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  huntSide: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minWidth: 0 },
  preySide: { justifyContent: 'flex-end' },
  hunter: { borderWidth: 2, borderColor: 'rgba(250,82,82,0.4)' },
  preyAvatar: { opacity: 0.75 },
  prey: { color: colors.textBody },
  ratio: { alignItems: 'center', paddingHorizontal: spacing.sm },
  ratioText: { color: colors.text, fontSize: 18, fontWeight: '700' },
  huntGames: { color: colors.textFaint, fontSize: 11, textAlign: 'center' },
});
