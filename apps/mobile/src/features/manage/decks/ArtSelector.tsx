/** Pick a commander's artwork from its printings (port of web's ArtSelectorModal) */
import type { CommanderPrinting } from '@podpal/api-client';
import { scryfallGetCommanderPrintingsOptions } from '@podpal/api-client/query';
import { legacyColors as colors, legacyFontSizes as fontSizes, legacyRadii as radii, legacySpacing as spacing } from '@podpal/tokens';
import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { Check } from 'lucide-react-native';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { ErrorState } from '@/components/display/Section';
import { Sheet } from '@/components/display/Sheet';
import { EmptyState } from '@/components/ui';

const COLUMNS = 3;

/** The image a printing contributes to a deck: art crop first, as on web */
export function printingImage(printing: CommanderPrinting): string {
  return printing.image_art_crop || printing.image_normal || '';
}

export function ArtSelector({
  commander,
  currentImageUrl,
  visible,
  onSelect,
  onClose,
}: {
  commander: string;
  currentImageUrl: string;
  visible: boolean;
  onSelect: (imageUrl: string) => void;
  onClose: () => void;
}) {
  const { width, height } = useWindowDimensions();
  const printings = useQuery({
    ...scryfallGetCommanderPrintingsOptions({ path: { name: commander } }),
    enabled: visible && !!commander,
    staleTime: 60 * 60_000,
  });
  const list = printings.data?.printings ?? [];
  const selected = list.find((p) => p.image_art_crop === currentImageUrl || p.image_normal === currentImageUrl);
  const tileWidth = (Math.min(width, 640) - spacing.lg * 2 - spacing.sm * (COLUMNS - 1)) / COLUMNS;

  return (
    <Sheet visible={visible} onClose={onClose} title={commander}>
      {printings.isPending ? (
        <ActivityIndicator color={colors.primary} style={styles.loading} />
      ) : printings.isError ? (
        <ErrorState onRetry={() => void printings.refetch()} />
      ) : list.length === 0 ? (
        <EmptyState title="No other artwork" />
      ) : (
        <ScrollView style={{ maxHeight: height * 0.65 }} contentContainerStyle={styles.grid}>
          {list.map((printing, index) => {
            const isSelected = !!selected && selected.illustration_id === printing.illustration_id;
            return (
              <Pressable
                key={`${printing.illustration_id ?? printing.set_code}-${index}`}
                onPress={() => {
                  onSelect(printingImage(printing));
                  onClose();
                }}
                accessibilityRole="button"
                accessibilityLabel={`${printing.set_name} ${printing.collector_number}`}
                accessibilityState={{ selected: isSelected }}
                style={({ pressed }) => [
                  styles.tile,
                  { width: tileWidth },
                  isSelected && styles.tileSelected,
                  pressed && styles.pressed,
                ]}
              >
                <View style={styles.card}>
                  {printing.image_normal ? (
                    <Image source={printing.image_normal} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} />
                  ) : null}
                  {isSelected && (
                    <View style={styles.check}>
                      <Check color={colors.text} size={14} strokeWidth={3} />
                    </View>
                  )}
                </View>
                <Text style={styles.set} numberOfLines={1}>
                  {printing.set_name}
                </Text>
                <Text style={styles.code} numberOfLines={1}>
                  {printing.set_code.toUpperCase()} #{printing.collector_number}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  loading: { paddingVertical: spacing.xxl },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  tile: {
    borderRadius: radii.md,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surfaceRaised,
    overflow: 'hidden',
    paddingBottom: spacing.xs,
  },
  tileSelected: { borderColor: colors.primary },
  pressed: { opacity: 0.8 },
  card: { aspectRatio: 488 / 680, backgroundColor: colors.background },
  check: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  set: { color: colors.text, fontSize: fontSizes.xs, fontWeight: '600', paddingHorizontal: spacing.xs, paddingTop: spacing.xs },
  code: { color: colors.textMuted, fontSize: 10, paddingHorizontal: spacing.xs },
});
