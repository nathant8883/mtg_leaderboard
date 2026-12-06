import { legacyColors as colors, legacyFontSizes as fontSizes, legacySpacing as spacing } from '@podpal/tokens';
import { ChevronRight } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Button, Card } from '@/components/ui';

/** Card with a heading and an optional "View All"-style action */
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
  return (
    <Card style={styles.card}>
      <View style={styles.header}>
        <Text style={styles.title}>{title}</Text>
        {action && onAction && (
          <Pressable onPress={onAction} hitSlop={8} accessibilityRole="link" style={styles.action}>
            <Text style={styles.actionLabel}>{action}</Text>
            <ChevronRight color={colors.primary} size={16} />
          </Pressable>
        )}
      </View>
      {children}
    </Card>
  );
}

/** Error with a retry button, for any failed query */
export function ErrorState({ title = "Couldn't load", onRetry }: { title?: string; onRetry?: () => void }) {
  return (
    <View style={styles.error}>
      <Text style={styles.errorText}>{title}</Text>
      {onRetry && <Button label="Retry" variant="secondary" onPress={onRetry} />}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { color: colors.text, fontSize: fontSizes.lg, fontWeight: '600' },
  action: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  actionLabel: { color: colors.primary, fontSize: fontSizes.sm, fontWeight: '600' },
  error: { alignItems: 'center', justifyContent: 'center', gap: spacing.md, paddingVertical: spacing.xxl },
  errorText: { color: colors.textMuted, fontSize: fontSizes.sm },
});
