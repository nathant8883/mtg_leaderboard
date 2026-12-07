import { Children, useCallback, useRef, useState, type ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { makeStyles } from '@/theme';
import { Button, type ButtonVariant } from '@/ui/Button';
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
  /** What is about to happen, as a question: "Delete Ninja Tax?" */
  title: string;
  /** The word on the button that goes ahead: "Delete". */
  action: string;
  /** The word on the button that does not. Default "Cancel". */
  cancel?: string;
  /** The look of the button that goes ahead. Default `danger`. */
  variant?: ButtonVariant;
  onConfirm: () => void;
  /** Cancel, a tap outside, the back button. Set `open` false in it. */
  onClose: () => void;
  /** The action is under way: both buttons wait. */
  busy?: boolean;
  testID?: string;
}

/** A sheet that asks before something that cannot be taken back: the question, Cancel and the action. */
export function ConfirmSheet({ open, title, action, cancel = 'Cancel', variant = 'danger', onConfirm, onClose, busy = false, testID }: ConfirmSheetProps) {
  return (
    <Sheet open={open} onClose={onClose} title={title} testID={testID}>
      <SheetActions>
        <Button variant="secondary" disabled={busy} onPress={onClose}>
          {cancel}
        </Button>
        <Button variant={variant} disabled={busy} onPress={onConfirm}>
          {action}
        </Button>
      </SheetActions>
    </Sheet>
  );
}

export interface ConfirmOptions {
  /** The question: "Delete Ninja Tax?" */
  title: string;
  /** The word on the button that goes ahead: "Delete". */
  action: string;
  cancel?: string;
  variant?: ButtonVariant;
}

/**
 * `ConfirmSheet` as a question you can await. `confirm(…)` resolves true when the action is
 * pressed and false when the sheet is closed any other way. Draw `sheet` once in the screen.
 */
export function useConfirm(): { confirm: (options: ConfirmOptions) => Promise<boolean>; sheet: ReactNode } {
  const [asking, setAsking] = useState<ConfirmOptions | null>(null);
  // What was asked last stays drawn while the sheet slides away
  const [shown, setShown] = useState<ConfirmOptions | null>(null);
  const answer = useRef<((value: boolean) => void) | null>(null);

  const settle = useCallback((value: boolean) => {
    answer.current?.(value);
    answer.current = null;
    setAsking(null);
  }, []);

  const confirm = useCallback((options: ConfirmOptions) => {
    // A second question while one is open answers the first with no
    answer.current?.(false);
    setAsking(options);
    setShown(options);
    return new Promise<boolean>((resolve) => {
      answer.current = resolve;
    });
  }, []);

  const sheet = (
    <ConfirmSheet
      open={asking != null}
      title={shown?.title ?? ''}
      action={shown?.action ?? ''}
      cancel={shown?.cancel}
      variant={shown?.variant}
      onConfirm={() => settle(true)}
      onClose={() => settle(false)}
    />
  );

  return { confirm, sheet };
}

const useStyles = makeStyles(({ space }) => ({
  actions: { flexDirection: 'row', gap: 10 },
  action: { flex: 1, minWidth: 0 },
  stacked: { gap: space[3], paddingTop: space[2] },
}));
