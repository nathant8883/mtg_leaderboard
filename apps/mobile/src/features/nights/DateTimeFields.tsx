/**
 * The night form's day and start time: a box in the input's look that opens a sheet, drawn from
 * the kit so Android and iOS show the same thing. The day is a month of days; the time is the
 * hour, the minute and AM or PM.
 */
import { useState } from 'react';
import { View } from 'react-native';

import {
  clockParts,
  clockText,
  clockTime,
  dayFieldLabel,
  dayKey,
  minuteChoices,
  monthTitle,
  monthWeeks,
  parseDayKey,
  type ClockParts,
} from '@/features/nights/nightLogic';
import { makeStyles, useTheme } from '@/theme';
import { Button, Icon, IconButton, Press, Ring, Segmented, Sheet, Text, type IconName } from '@/ui';

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const HOURS = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];

/** The box a field's sheet opens from, in the look of the kit's `Select`. */
function PickerBox({ label, value, icon, open, disabled, onPress }: { label: string; value: string; icon: IconName; open: boolean; disabled?: boolean; onPress: () => void }) {
  const styles = useStyles();
  const { colors, radius, size } = useTheme();
  return (
    <Press onPress={onPress} disabled={disabled} label={`${label}, ${value}`} state={{ expanded: open }} style={styles.box} disabledStyle={styles.disabled}>
      <Ring color={colors.lineSubtle} width={1} radius={radius.sm} />
      <Icon name={icon} size={size.iconS} color={colors.textTertiary} />
      <Text numberOfLines={1} style={styles.value}>
        {value}
      </Text>
      <Icon name="chevron" size={size.iconS} color={colors.textTertiary} />
    </Press>
  );
}

export function DateField({ label, value, onChange, disabled }: { label: string; value: string; onChange: (day: string) => void; disabled?: boolean }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const chosen = parseDayKey(value) ?? new Date();
  const [shown, setShown] = useState({ year: chosen.getFullYear(), month: chosen.getMonth() });
  const today = dayKey(new Date());

  const show = () => {
    setShown({ year: chosen.getFullYear(), month: chosen.getMonth() });
    setOpen(true);
  };
  const step = (by: number) => {
    const next = new Date(shown.year, shown.month + by, 1);
    setShown({ year: next.getFullYear(), month: next.getMonth() });
  };

  return (
    <>
      <PickerBox label={label} value={dayFieldLabel(value)} icon="calendar" open={open} disabled={disabled} onPress={show} />
      <Sheet open={open} onClose={() => setOpen(false)} label={label}>
        <View style={styles.monthHead}>
          <IconButton icon="back" label="Earlier month" variant="plain" onPress={() => step(-1)} />
          <Text variant="title" accessibilityRole="header">
            {monthTitle(shown.year, shown.month)}
          </Text>
          <IconButton icon="next" label="Later month" variant="plain" onPress={() => step(1)} />
        </View>
        <View style={styles.week} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          {WEEKDAYS.map((day, index) => (
            <Text key={index} variant="caption" color="textTertiary" align="center" style={styles.cell}>
              {day}
            </Text>
          ))}
        </View>
        {monthWeeks(shown.year, shown.month).map((week, row) => (
          <View key={row} style={styles.week}>
            {week.map((day, index) => {
              if (!day) return <View key={index} style={styles.cell} />;
              const key = dayKey(day);
              const on = key === value;
              return (
                <View key={index} style={styles.cell}>
                  <Press
                    onPress={() => {
                      onChange(key);
                      setOpen(false);
                    }}
                    role="radio"
                    state={{ selected: on }}
                    label={`${WEEKDAY_NAMES[day.getDay()]} ${monthTitle(day.getFullYear(), day.getMonth()).split(' ')[0]} ${day.getDate()}`}
                    scale={0.94}
                    style={[styles.day, on && styles.dayOn]}
                  >
                    {key === today && !on ? <Ring color={colors.lineStrong} width={1} radius={20} /> : null}
                    <Text variant="body" tabular color={on ? 'textInverse' : 'textPrimary'}>
                      {day.getDate()}
                    </Text>
                  </Press>
                </View>
              );
            })}
          </View>
        ))}
        <View style={styles.foot} />
      </Sheet>
    </>
  );
}

export function TimeField({ label, value, onChange, disabled }: { label: string; value: string; onChange: (time: string) => void; disabled?: boolean }) {
  const styles = useStyles();
  const [open, setOpen] = useState(false);
  const parts = clockParts(value);
  const set = (change: Partial<ClockParts>) => onChange(clockTime({ ...parts, ...change }));

  return (
    <>
      <PickerBox label={label} value={clockText(value)} icon="timer" open={open} disabled={disabled} onPress={() => setOpen(true)} />
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title={clockText(value)}
        action={
          <Button size="s" onPress={() => setOpen(false)}>
            Done
          </Button>
        }
      >
        <View style={styles.hours} accessibilityRole="radiogroup" accessibilityLabel="Hour">
          {HOURS.map((hour) => {
            const on = hour === parts.hour;
            return (
              <View key={hour} style={styles.hourCell}>
                <Press
                  onPress={() => set({ hour })}
                  role="radio"
                  state={{ selected: on }}
                  label={`${hour} o'clock`}
                  scale={0.96}
                  style={[styles.hour, on && styles.hourOn]}
                >
                  <Text variant="statS" color={on ? 'textInverse' : 'textPrimary'}>
                    {hour}
                  </Text>
                </Press>
              </View>
            );
          })}
        </View>
        <Segmented
          style={styles.part}
          label="Minute"
          options={minuteChoices(parts.minute).map((minute) => ({ value: minute, label: `:${String(minute).padStart(2, '0')}` }))}
          value={parts.minute}
          onChange={(minute) => set({ minute })}
        />
        <Segmented
          style={styles.part}
          label="AM or PM"
          options={[
            { value: 'am', label: 'AM' },
            { value: 'pm', label: 'PM' },
          ]}
          value={parts.pm ? 'pm' : 'am'}
          onChange={(half) => set({ pm: half === 'pm' })}
        />
        <View style={styles.foot} />
      </Sheet>
    </>
  );
}

const useStyles = makeStyles(({ colors, radius, space }) => ({
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 48,
    paddingHorizontal: 14,
    backgroundColor: colors.bgSunken,
    borderRadius: radius.sm,
  },
  value: { flex: 1, minWidth: 0 },
  disabled: { opacity: 0.38 },
  monthHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space[2] },
  week: { flexDirection: 'row' },
  cell: { flex: 1, alignItems: 'center', paddingVertical: 2 },
  day: { width: 40, height: 40, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
  dayOn: { backgroundColor: colors.accent },
  hours: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -space[1] },
  hourCell: { width: '25%', padding: space[1] },
  hour: { height: 44, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bgSunken },
  hourOn: { backgroundColor: colors.accent },
  part: { marginTop: space[3] },
  foot: { height: space[4] },
}));
