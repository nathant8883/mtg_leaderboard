import { ScrollView, View, type StyleProp, type ViewStyle } from 'react-native';

import { makeStyles, useTheme } from '@/theme';
import { Icon, type IconName } from '@/ui/Icon';
import { Press } from '@/ui/internal/Press';
import { elevationStyle } from '@/ui/internal/util';
import { Text } from '@/ui/Text';

/** One choice: a bare value (shown as it is), or a value with its own words or icon. */
export type ChoiceOption<T extends string | number> =
  | T
  | {
      value: T;
      /** Default: the value. */
      label?: string;
      /** Drawn in place of the words (a crown for the final round). Give `accessibilityLabel` with it. */
      icon?: IconName;
      accessibilityLabel?: string;
      disabled?: boolean;
    };

function normalise<T extends string | number>(option: ChoiceOption<T>) {
  return typeof option === 'object' ? { ...option, label: option.label ?? String(option.value) } : { value: option, label: String(option) };
}

export interface SegmentedProps<T extends string | number> {
  options: readonly ChoiceOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** The big-numeral form (starting life). */
  big?: boolean;
  /** `radio` sets a value (default); `tabs` switches what is shown. */
  kind?: 'radio' | 'tabs';
  /** Names the group for screen readers. */
  label?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

/** A segmented control: one choice of a few, all in view. */
export function Segmented<T extends string | number>({ options, value, onChange, big = false, kind = 'radio', label, testID, style }: SegmentedProps<T>) {
  const styles = useStyles();
  const { colors, name } = useTheme();
  return (
    <View style={[styles.seg, style]} accessibilityRole={kind === 'tabs' ? 'tablist' : 'radiogroup'} accessibilityLabel={label} testID={testID}>
      {options.map((raw) => {
        const option = normalise(raw);
        const on = option.value === value;
        const ink = on ? colors.textPrimary : colors.textSecondary;
        return (
          <Press
            key={option.value}
            onPress={() => onChange(option.value)}
            disabled={option.disabled}
            role={kind === 'tabs' ? 'tab' : 'radio'}
            state={kind === 'tabs' ? { selected: on } : { checked: on }}
            label={option.accessibilityLabel ?? option.label}
            focusRing="inside"
            style={[styles.option, big && styles.optionBig, on && styles.optionOn, on && elevationStyle(name, 2)]}
            disabledStyle={styles.disabled}
          >
            {option.icon ? (
              <Icon name={option.icon} size={big ? 28 : 16} color={ink} />
            ) : (
              <Text style={[big ? styles.textBig : styles.text, { color: ink }]} numberOfLines={1}>
                {option.label}
              </Text>
            )}
          </Press>
        );
      })}
    </View>
  );
}

export interface TabsProps<T extends string | number> {
  tabs: readonly ChoiceOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Names the tabs for screen readers. */
  label?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

/** Text tabs with an accent underline (Stats, the deck page). Scrolls sideways when it runs out of room. */
export function Tabs<T extends string | number>({ tabs, value, onChange, label, testID, style }: TabsProps<T>) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <View style={style} testID={testID}>
      <View style={styles.tabsLine} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabsRail} accessibilityRole="tablist" accessibilityLabel={label}>
        {tabs.map((raw) => {
          const tab = normalise(raw);
          const on = tab.value === value;
          return (
            <Press
              key={tab.value}
              onPress={() => onChange(tab.value)}
              disabled={tab.disabled}
              role="tab"
              state={{ selected: on }}
              label={tab.accessibilityLabel ?? tab.label}
              focusRing="inside"
              hitSlop={{ top: 4, bottom: 4, left: 10, right: 10 }}
              style={[styles.tab, on && styles.tabOn]}
              disabledStyle={styles.disabled}
            >
              <Text style={[styles.tabText, { color: on ? colors.textPrimary : colors.textTertiary }]}>{tab.label}</Text>
            </Press>
          );
        })}
      </ScrollView>
    </View>
  );
}

const useStyles = makeStyles(({ colors, radius, space, type }) => ({
  seg: { flexDirection: 'row', padding: 3, gap: 2, backgroundColor: colors.bgSunken, borderRadius: radius.sm },
  option: { flex: 1, height: 34, alignItems: 'center', justifyContent: 'center', borderRadius: 6 },
  optionBig: { height: 64 },
  optionOn: { backgroundColor: colors.bgRaised },
  text: { fontFamily: type.title.fontFamily, fontSize: 14, lineHeight: 18 },
  textBig: { fontFamily: type.displayM.fontFamily, fontSize: 30, lineHeight: 36 },
  disabled: { opacity: 0.38 },
  tabsLine: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 1, backgroundColor: colors.lineSubtle },
  tabsRail: { gap: space[5] },
  // 37 high as in the mocks; the chosen tab's underline sits on the rail's own line
  tab: { paddingVertical: 8, borderBottomWidth: 2, borderBottomColor: 'transparent' },
  tabOn: { borderBottomColor: colors.accent },
  tabText: { fontFamily: type.title.fontFamily, fontSize: 15, lineHeight: 19 },
}));
