/**
 * Full-screen stage for a cinematic: steps through timed phases, then calls
 * onDone. A tap anywhere (or Android back) skips the rest.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Modal, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { makeStyles, useTheme } from '@/theme';

export type Schedule<P extends string> = readonly (readonly [P, number])[];

export function CinematicStage<P extends string>({
  schedule,
  onDone,
  corner,
  children,
}: {
  /** Phases in order, each with how long it holds (ms) */
  schedule: Schedule<P>;
  onDone: () => void;
  /** Pinned top-right, e.g. round dots */
  corner?: ReactNode;
  children: (phase: P) => ReactNode;
}) {
  const styles = useStyles();
  const { space } = useTheme();
  const [index, setIndex] = useState(0);
  const insets = useSafeAreaInsets();
  const doneRef = useRef(onDone);
  useEffect(() => {
    doneRef.current = onDone;
  }, [onDone]);

  useEffect(() => {
    const hold = schedule[index]?.[1] ?? 0;
    const timer = setTimeout(() => {
      if (index + 1 < schedule.length) setIndex(index + 1);
      else doneRef.current();
    }, hold);
    return () => clearTimeout(timer);
  }, [index, schedule]);

  const phase = schedule[Math.min(index, schedule.length - 1)][0];

  return (
    <Modal visible animationType="fade" onRequestClose={onDone} statusBarTranslucent navigationBarTranslucent>
      <Pressable style={styles.stage} onPress={onDone} accessibilityRole="button" accessibilityLabel="Skip">
        <View style={styles.fill} key={phase}>
          {children(phase)}
        </View>
        {corner && <View style={[styles.corner, { top: insets.top + space[3] }]}>{corner}</View>}
      </Pressable>
    </Modal>
  );
}

const useStyles = makeStyles(({ colors, space }) => ({
  stage: { flex: 1, backgroundColor: colors.bgCanvas },
  fill: { flex: 1 },
  corner: { position: 'absolute', right: space[4] },
}));
