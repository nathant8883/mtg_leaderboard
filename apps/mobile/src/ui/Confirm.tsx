import { Children, type ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { makeStyles } from '@/theme';
import { Button } from '@/ui/Button';
import { Sheet } from '@/ui/Sheet';

export interface SheetActionsProps {
  /** Two `Button`s: the one that leaves first, the one that goes ahead second. */
  children: ReactNode;
  /** One over the other, each full width: the foot of a confirming sheet. */
  stacked?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** The buttons at the foot of a sheet or a card: side by side and equally wide, or stacked. */
export function SheetActions({ children, stacked = false, style }: SheetActionsProps) {
  const styles = useStyles();
  if (stacked) return <View style={[styles.stacked, style]}>{children}</View>;
  return (
    <View style={[styles.actions, style]}>
      {Children.toArray(children).map((child, index) => (
        <View key={(child as { key?: string | null }).key ?? index} style={styles.action}>
          {child}
        </View>
      ))}
    </View>
  );
}

export interface ConfirmSheetProps {
  open: boolean;
  /** What is about to happen, as a question: "Remove Jess?" */
  title: string;
  /** The words on the button that goes ahead. */
  confirm: string;
  onConfirm: () => void;
  /** Cancel, a tap outside, the back button. Set `open` false in it. */
  onClose: () => void;
  /** The action is under way: both buttons wait. */
  busy?: boolean;
  /** Default "Cancel". */
  cancel?: string;
  testID?: string;
}

/** A sheet that asks before something that cannot be undone: the danger button over Cancel. */
export function ConfirmSheet({ open, title, confirm, onConfirm, onClose, busy = false, cancel = 'Cancel', testID }: ConfirmSheetProps) {
  return (
    <Sheet open={open} onClose={onClose} title={title} testID={testID}>
      <SheetActions stacked>
        <Button variant="danger" block disabled={busy} onPress={onConfirm}>
          {confirm}
        </Button>
        <Button variant="secondary" block disabled={busy} onPress={onClose}>
          {cancel}
        </Button>
      </SheetActions>
    </Sheet>
  );
}

const useStyles = makeStyles(({ space }) => ({
  actions: { flexDirection: 'row', gap: 10 },
  action: { flex: 1, minWidth: 0 },
  stacked: { gap: space[3], paddingTop: space[2] },
}));
