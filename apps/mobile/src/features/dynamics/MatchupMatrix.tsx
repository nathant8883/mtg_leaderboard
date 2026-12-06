import type { MatchupsResponse } from '@podpal/api-client';
import { TIERS, WIN_RATE_TIER_THRESHOLDS as T } from '@podpal/core';
import { legacyColors as colors, legacyRadii as radii, legacySpacing as spacing } from '@podpal/tokens';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { TONE_COLORS } from './parts';
import { buildMatrix, firstName, MATCHUP_MIN_GAMES, type MatrixCell, type MatrixRow } from './shape';

const CELL_W = 56;
const CELL_H = 44;
const GAP = 4;
const NAME_W = 72;

const pct = (rate: number) => Math.round(rate * 100);
const TIER_LEGEND = [
  { tier: 'S', range: `${pct(T.S)}%+` },
  { tier: 'A', range: `${pct(T.A)}%+` },
  { tier: 'B', range: `${pct(T.B)}%+` },
  { tier: 'D', range: `<${pct(T.B)}%` },
] as const;

/**
 * Head-to-head grid: row player's win rate against each column player. Names
 * stay pinned on the left while the cells scroll sideways.
 */
export function MatchupMatrix({ data, currentPlayerId }: { data: MatchupsResponse; currentPlayerId: string }) {
  const rows = buildMatrix(data.players, data.matchups);
  const [selected, setSelected] = useState<{ row: number; col: number } | null>(null);
  const selectedCell = selected ? rows[selected.row]?.cells[selected.col] : undefined;

  return (
    <View style={styles.root}>
      <View style={styles.grid}>
        <View style={{ width: NAME_W, gap: GAP }}>
          <View style={styles.corner}>
            <Text style={styles.vs}>vs</Text>
          </View>
          {rows.map((row) => (
            <View key={row.player.id} style={styles.rowName}>
              <Name name={row.player.name} me={row.player.id === currentPlayerId} />
            </View>
          ))}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: GAP }}>
          <View style={{ gap: GAP }}>
            <View style={styles.headerRow}>
              {rows.map((row) => (
                <View key={row.player.id} style={styles.colName}>
                  <Name name={row.player.name} me={row.player.id === currentPlayerId} center />
                </View>
              ))}
            </View>
            {rows.map((row, r) => (
              <View key={row.player.id} style={styles.cellRow}>
                {row.cells.map((cell, c) => (
                  <Cell
                    key={rows[c].player.id}
                    cell={cell}
                    active={selected?.row === r && selected.col === c}
                    onPress={() => setSelected(selected?.row === r && selected.col === c ? null : { row: r, col: c })}
                  />
                ))}
              </View>
            ))}
          </View>
        </ScrollView>
      </View>

      {selected && selectedCell && (selectedCell.kind === 'rated' || selectedCell.kind === 'few') && (
        <Detail rows={rows} row={selected.row} col={selected.col} cell={selectedCell} />
      )}

      <View style={styles.legend}>
        {TIER_LEGEND.map(({ tier, range }) => (
          <View key={tier} style={styles.legendItem}>
            <View style={[styles.legendSwatch, { backgroundColor: `${TIERS[tier].color}33` }]} />
            <Text style={styles.legendLabel}>
              {tier} {range}
            </Text>
          </View>
        ))}
        <View style={styles.legendItem}>
          <View style={[styles.legendSwatch, styles.fewSwatch]} />
          <Text style={styles.legendLabel}>&lt;{MATCHUP_MIN_GAMES}g</Text>
        </View>
      </View>
    </View>
  );
}

function Name({ name, me, center = false }: { name: string; me: boolean; center?: boolean }) {
  return (
    <Text style={[styles.name, me && styles.me, center && styles.center]} numberOfLines={1}>
      {firstName(name)}
    </Text>
  );
}

function Cell({ cell, active, onPress }: { cell: MatrixCell; active: boolean; onPress: () => void }) {
  if (cell.kind === 'self' || cell.kind === 'empty') {
    return (
      <View style={[styles.cell, styles.cellEmpty]}>
        <Text style={styles.cellMuted}>—</Text>
      </View>
    );
  }
  const tier = cell.kind === 'rated' ? TIERS[cell.tier] : null;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={cell.kind === 'rated' ? `${Math.round(cell.winRate)}% over ${cell.games} games` : `${cell.games} games`}
      style={[
        styles.cell,
        tier ? { backgroundColor: `${tier.color}33` } : styles.cellEmpty,
        active && styles.cellActive,
      ]}
    >
      {cell.kind === 'rated' ? (
        <>
          <Text style={styles.cellValue}>{Math.round(cell.winRate)}%</Text>
          <Text style={styles.cellGames}>{cell.games}g</Text>
        </>
      ) : (
        <Text style={styles.cellMuted}>{cell.games}g</Text>
      )}
    </Pressable>
  );
}

function Detail({
  rows,
  row,
  col,
  cell,
}: {
  rows: MatrixRow[];
  row: number;
  col: number;
  cell: Extract<MatrixCell, { kind: 'rated' | 'few' }>;
}) {
  return (
    <View style={styles.detail}>
      <Text style={styles.detailTitle} numberOfLines={1}>
        {rows[row].player.name} vs {rows[col].player.name}
      </Text>
      <View style={styles.detailStats}>
        <DetailStat label="Wins" value={String(cell.record.wins)} color={TONE_COLORS.good} />
        <DetailStat label="Losses" value={String(cell.record.losses)} color={TONE_COLORS.bad} />
        <DetailStat label="Games" value={String(cell.games)} color={colors.text} />
        <DetailStat
          label="Win Rate"
          value={`${cell.record.win_rate.toFixed(1)}%`}
          color={cell.kind === 'rated' ? TIERS[cell.tier].color : colors.textMuted}
        />
      </View>
    </View>
  );
}

function DetailStat({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <View style={styles.detailStat}>
      <Text style={[styles.detailValue, { color }]}>{value}</Text>
      <Text style={styles.detailLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.md },
  grid: { flexDirection: 'row', gap: GAP },
  corner: { height: 20, justifyContent: 'flex-end' },
  vs: { color: colors.textMuted, fontSize: 11 },
  rowName: { height: CELL_H, justifyContent: 'center' },
  headerRow: { flexDirection: 'row', gap: GAP, height: 20 },
  colName: { width: CELL_W, justifyContent: 'flex-end' },
  cellRow: { flexDirection: 'row', gap: GAP },
  name: { color: colors.text, fontSize: 12, fontWeight: '600' },
  me: { color: colors.primary },
  center: { textAlign: 'center' },
  cell: { width: CELL_W, height: CELL_H, borderRadius: radii.sm, alignItems: 'center', justifyContent: 'center' },
  cellEmpty: { backgroundColor: colors.background },
  cellActive: { borderWidth: 1, borderColor: colors.primary },
  cellValue: { color: colors.text, fontSize: 14, fontWeight: '700' },
  cellGames: { color: colors.textMuted, fontSize: 10 },
  cellMuted: { color: colors.textMuted, fontSize: 12 },
  detail: { backgroundColor: colors.background, borderRadius: radii.md, padding: spacing.md, gap: spacing.md },
  detailTitle: { color: colors.text, fontSize: 14, fontWeight: '600' },
  detailStats: { flexDirection: 'row' },
  detailStat: { flex: 1, alignItems: 'center' },
  detailValue: { fontSize: 20, fontWeight: '700' },
  detailLabel: { color: colors.textMuted, fontSize: 11 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.md },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  legendSwatch: { width: 12, height: 12, borderRadius: 3 },
  fewSwatch: { backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border },
  legendLabel: { color: colors.textMuted, fontSize: 11 },
});
