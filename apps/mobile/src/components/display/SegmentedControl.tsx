import { legacyColors as colors, legacyRadii as radii, legacySpacing as spacing } from '@podpal/tokens';
import { Pressable, StyleSheet, Text, View } from 'react-native';

/** Same-on-both-platforms segmented control */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
}: {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <View style={styles.track} accessibilityRole="tablist">
      {options.map((option) => {
        const active = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(option.value)}
            style={[styles.segment, active && styles.active]}
          >
            <Text style={[styles.label, active && styles.activeLabel]}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radii.md,
    padding: 3,
  },
  segment: {
    flex: 1,
    minHeight: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.sm,
    paddingHorizontal: spacing.md,
  },
  active: { backgroundColor: colors.surfaceRaised, boxShadow: '0 1px 3px rgba(0,0,0,0.4)' },
  label: { color: colors.textMuted, fontWeight: '600', fontSize: 14 },
  activeLabel: { color: colors.text },
});
