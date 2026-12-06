import { legacyColors as colors, legacyRadii as radii, legacySpacing as spacing } from '@podpal/tokens';
import { Check, ChevronDown } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { LiveChip } from '@/components/display/LiveChip';
import { Sheet } from '@/components/display/Sheet';
import { useSeason, type SeasonSelection } from '@/features/stats/season';

/** Pill that switches every stats view between seasons and all time */
export function SeasonSelector() {
  const { seasons, currentSeason, selected, setSelected, selectedSeason } = useSeason();
  const [open, setOpen] = useState(false);

  // Preseason: nothing to choose yet
  if (seasons.length === 0) return null;

  const label = selected === 'all' ? 'All Time' : (selectedSeason?.label ?? 'Season');
  const live = selected !== 'all' && (selected === 'current' || selectedSeason?.is_current);

  const choose = (value: SeasonSelection) => {
    setSelected(value);
    setOpen(false);
  };

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`Season: ${label}`}
        style={({ pressed }) => [styles.pill, pressed && styles.pressed]}
      >
        <Text style={styles.pillLabel} numberOfLines={1}>
          {label}
        </Text>
        {live && <LiveChip />}
        <ChevronDown color={colors.textMuted} size={14} strokeWidth={2.5} />
      </Pressable>

      <Sheet visible={open} onClose={() => setOpen(false)} title="Season">
        <View style={styles.options}>
          {seasons.map((season) => {
            const active = season.is_current ? selected === 'current' : selected === season.number;
            return (
              <Option
                key={season.number}
                active={active}
                label={season.label}
                detail={season.is_current ? <LiveChip /> : <Text style={styles.detail}>{season.quarter_label}</Text>}
                onPress={() => choose(season.number === currentSeason?.number ? 'current' : season.number)}
              />
            );
          })}
          <View style={styles.divider} />
          <Option active={selected === 'all'} label="All Time" onPress={() => choose('all')} />
        </View>
      </Sheet>
    </>
  );
}

function Option({
  active,
  label,
  detail,
  onPress,
}: {
  active: boolean;
  label: string;
  detail?: React.ReactNode;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      style={({ pressed }) => [styles.option, active && styles.optionActive, pressed && styles.pressed]}
    >
      <View style={styles.check}>{active && <Check color={colors.primary} size={16} strokeWidth={3} />}</View>
      <Text style={[styles.optionLabel, active && styles.optionLabelActive]}>{label}</Text>
      <View style={styles.spacer} />
      {detail}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceRaised,
    alignSelf: 'flex-start',
    flexShrink: 1,
  },
  pressed: { opacity: 0.7 },
  pillLabel: { color: colors.text, fontSize: 14, fontWeight: '600', flexShrink: 1 },
  options: { gap: 2 },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 48,
    paddingHorizontal: spacing.md,
    borderRadius: radii.sm,
  },
  optionActive: { backgroundColor: 'rgba(102,126,234,0.15)' },
  check: { width: 18 },
  optionLabel: { color: colors.textBody, fontSize: 16, fontWeight: '600' },
  optionLabelActive: { color: colors.text },
  spacer: { flex: 1 },
  detail: { color: colors.textMuted, fontSize: 13 },
  divider: { height: 1, backgroundColor: colors.border, marginVertical: spacing.xs },
});
