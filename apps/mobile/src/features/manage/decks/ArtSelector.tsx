/** Pick a commander's artwork from its printings */
import type { CommanderPrinting } from '@podpal/api-client';
import { scryfallGetCommanderPrintingsOptions } from '@podpal/api-client/query';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { View } from 'react-native';

import { makeStyles } from '@/theme';
import { CardFace, EmptyState, LoadFailed, LoadingBlock, Sheet, Text } from '@/ui';

const COLUMNS = 3;
const GAP = 8;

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
  const styles = useStyles();
  const [width, setWidth] = useState(0);
  const printings = useQuery({
    ...scryfallGetCommanderPrintingsOptions({ path: { name: commander } }),
    enabled: visible && !!commander,
    staleTime: 60 * 60_000,
  });
  const list = printings.data?.printings ?? [];
  const selected = list.find((p) => p.image_art_crop === currentImageUrl || p.image_normal === currentImageUrl);
  const tileWidth = width > 0 ? Math.floor((width - GAP * (COLUMNS - 1)) / COLUMNS) : 0;

  return (
    <Sheet open={visible} onClose={onClose} title={commander}>
      {printings.isPending ? (
        <LoadingBlock />
      ) : printings.isError ? (
        <LoadFailed onRetry={() => void printings.refetch()} />
      ) : list.length === 0 ? (
        <EmptyState icon="deck" title="No other art" />
      ) : (
        <View style={styles.grid} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
          {tileWidth > 0 &&
            list.map((printing, index) => {
              const isSelected = !!selected && selected.illustration_id === printing.illustration_id;
              return (
                <View key={`${printing.illustration_id ?? printing.set_code}-${index}`} style={{ width: tileWidth }}>
                  <CardFace
                    src={printing.image_normal}
                    name={`${printing.set_name} ${printing.collector_number}`}
                    selected={isSelected}
                    width={tileWidth}
                    onPress={() => {
                      onSelect(printingImage(printing));
                      onClose();
                    }}
                  />
                  <Text variant="label" numberOfLines={1} style={styles.set}>
                    {printing.set_name}
                  </Text>
                  <Text variant="caption" color="textSecondary" numberOfLines={1}>
                    {printing.set_code.toUpperCase()} #{printing.collector_number}
                  </Text>
                </View>
              );
            })}
        </View>
      )}
    </Sheet>
  );
}

const useStyles = makeStyles(({ space }) => ({
  grid: { flexDirection: 'row', flexWrap: 'wrap', columnGap: GAP, rowGap: space[3], paddingTop: space[2] },
  set: { marginTop: space[1] },
}));
