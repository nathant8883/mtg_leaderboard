import type { ReactNode } from 'react';
import { View } from 'react-native';

import { Card } from '@/components/ui';
import { makeStyles } from '@/theme';
import { Button, SectionHead, Text } from '@/ui';

/**
 * A titled block: the heading with its "View All"-style link, over a panel holding the
 * rows. New screens use `Section` and `Group` from the kit.
 */
export function Section({
  title,
  action,
  onAction,
  children,
}: {
  title: string;
  action?: string;
  onAction?: () => void;
  children: ReactNode;
}) {
  const styles = useStyles();
  return (
    <View>
      <SectionHead title={title} link={action && onAction ? { label: action, onPress: onAction } : undefined} />
      <Card style={styles.panel}>{children}</Card>
    </View>
  );
}

/** What a failed load shows, with a way to try again. */
export function ErrorState({ title = "Couldn't load", onRetry }: { title?: string; onRetry?: () => void }) {
  const styles = useStyles();
  return (
    <View style={styles.error}>
      <Text variant="bodyS" color="textSecondary" align="center">
        {title}
      </Text>
      {onRetry ? (
        <Button variant="secondary" size="s" onPress={onRetry}>
          Retry
        </Button>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles(({ space }) => ({
  panel: { gap: space[3] },
  error: { alignItems: 'center', justifyContent: 'center', gap: space[3], paddingVertical: space[8] },
}));
