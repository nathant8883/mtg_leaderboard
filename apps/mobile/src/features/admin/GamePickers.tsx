/** The sheets behind Edit game's Date, Pod and Length rows. */
import type { PodSummary } from '@podpal/api-client';
import { lengthSeconds, parseDay } from '@podpal/core';
import { useState } from 'react';
import { View } from 'react-native';

import { makeStyles, useTheme } from '@/theme';
import { Avatar, Button, Group, Icon, IconButton, Press, Row, Sheet, Text, TextField } from '@/ui';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

/** "2026-12-04" */
export function dayString(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export interface DateSheetProps {
  open: boolean;
  onClose: () => void;
  /** "2026-12-04" */
  value: string;
  onChange: (value: string) => void;
}

/** A month at a time; a tap on a day picks it and closes. */
export function DateSheet({ open, onClose, value, onChange }: DateSheetProps) {
  const styles = useStyles();
  const { colors } = useTheme();
  const chosen = parseDay(value) ?? new Date();
  const [month, setMonth] = useState(() => new Date(chosen.getFullYear(), chosen.getMonth(), 1));
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setMonth(new Date(chosen.getFullYear(), chosen.getMonth(), 1));
  }

  const first = month.getDay();
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells: (number | null)[] = [...Array(first).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  while (cells.length % 7 !== 0) cells.push(null);
  const today = dayString(new Date());

  return (
    <Sheet open={open} onClose={onClose} title="Date">
      <View style={styles.monthLine}>
        <IconButton icon="back" label="Previous month" variant="plain" onPress={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} />
        <Text variant="title" accessibilityRole="header">
          {MONTHS[month.getMonth()]} {month.getFullYear()}
        </Text>
        <IconButton icon="next" label="Next month" variant="plain" onPress={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))} />
      </View>
      <View style={styles.week}>
        {WEEKDAYS.map((day, index) => (
          <Text key={index} variant="caption" color="textTertiary" align="center" style={styles.weekday}>
            {day}
          </Text>
        ))}
      </View>
      <View style={styles.grid}>
        {cells.map((day, index) => {
          if (day == null) return <View key={index} style={styles.cell} />;
          const date = dayString(new Date(month.getFullYear(), month.getMonth(), day));
          const on = date === value;
          return (
            <Press
              key={index}
              label={`${MONTHS[month.getMonth()]} ${day}`}
              state={{ selected: on }}
              style={styles.cell}
              onPress={() => {
                onChange(date);
                onClose();
              }}
            >
              <View style={[styles.day, on && styles.dayOn]}>
                <Text variant="body" tabular style={{ color: on ? colors.actionPrimaryFg : date === today ? colors.accent : colors.textPrimary }}>
                  {day}
                </Text>
              </View>
            </Press>
          );
        })}
      </View>
    </Sheet>
  );
}

export interface PodSheetProps {
  open: boolean;
  onClose: () => void;
  pods: readonly PodSummary[];
  value: string | null;
  onChange: (podId: string) => void;
}

export function PodSheet({ open, onClose, pods, value, onChange }: PodSheetProps) {
  const { colors } = useTheme();
  return (
    <Sheet open={open} onClose={onClose} title="Pod">
      <Group plain>
        {pods.map((pod) => (
          <Row
            key={pod.id}
            flush
            leading={<Avatar name={pod.name} src={pod.custom_image || null} size="s" decorative />}
            title={pod.name}
            trailing={pod.id === value ? <Icon name="check" size={22} color={colors.accent} /> : undefined}
            onPress={() => {
              onChange(pod.id);
              onClose();
            }}
          />
        ))}
      </Group>
    </Sheet>
  );
}

export interface LengthSheetProps {
  open: boolean;
  onClose: () => void;
  seconds: number | null;
  onChange: (seconds: number | null) => void;
}

export function LengthSheet({ open, onClose, seconds, onChange }: LengthSheetProps) {
  return (
    <Sheet open={open} onClose={onClose} title="Length">
      {open ? <LengthFields seconds={seconds} onDone={(next) => { onChange(next); onClose(); }} /> : null}
    </Sheet>
  );
}

function LengthFields({ seconds, onDone }: { seconds: number | null; onDone: (seconds: number | null) => void }) {
  const styles = useStyles();
  // Whole minutes, as the Length row writes it (lengthParts rounds to the nearest)
  const whole = Math.floor((seconds ?? 0) / 60);
  const start = { hours: Math.floor(whole / 60), minutes: whole % 60 };
  const startHours = seconds ? String(start.hours) : '';
  const startMinutes = seconds ? String(start.minutes) : '';
  const [hours, setHours] = useState(startHours);
  const [minutes, setMinutes] = useState(startMinutes);
  const number = (text: string) => Number.parseInt(text.replace(/\D/g, ''), 10) || 0;
  // Left as it was, the length keeps its seconds
  const unchanged = hours === startHours && minutes === startMinutes;
  return (
    <View style={styles.length}>
      <View style={styles.lengthFields}>
        <TextField label="Hours" value={hours} onChangeText={setHours} keyboardType="number-pad" fieldStyle={styles.grow} selectTextOnFocus />
        <TextField label="Minutes" value={minutes} onChangeText={setMinutes} keyboardType="number-pad" fieldStyle={styles.grow} selectTextOnFocus />
      </View>
      <Button block onPress={() => onDone(unchanged ? seconds : lengthSeconds(number(hours), number(minutes)))}>
        Done
      </Button>
    </View>
  );
}

const useStyles = makeStyles(({ colors, radius, space }) => ({
  monthLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  week: { flexDirection: 'row', marginTop: space[2] },
  grid: { flexDirection: 'row', flexWrap: 'wrap', paddingBottom: space[2] },
  cell: { width: `${100 / 7}%`, height: 44, alignItems: 'center', justifyContent: 'center' },
  weekday: { width: `${100 / 7}%` },
  day: { width: 38, height: 38, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
  dayOn: { backgroundColor: colors.actionPrimaryBg },
  length: { gap: space[5], paddingTop: space[2], paddingBottom: space[2] },
  lengthFields: { flexDirection: 'row', gap: space[3] },
  grow: { flex: 1 },
}));
