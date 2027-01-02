import { View } from 'react-native';

import { PhotoPencil, PodAvatar } from '@/features/admin/parts';
import { makeStyles } from '@/theme';
import { Knot, Text } from '@/ui';

const FACE = 64;

export interface PodHeadProps {
  name: string;
  picture?: string | null;
  /** In order: "6 players", "48 games". */
  figures: readonly { value: number; word: string }[];
  description?: string | null;
  /** Draws the pencil on the picture. */
  onPicture?: () => void;
}

/** The top of a pod's page, and of All pods: the picture (the knot without one) beside the name and its figures. */
export function PodHead({ name, picture, figures, description, onPicture }: PodHeadProps) {
  const styles = useStyles();
  return (
    <>
      <View style={styles.head}>
        {onPicture ? (
          <PhotoPencil name={name} src={picture || null} label="Change picture" size={FACE} placeholder={<Knot size={Math.round(FACE * 0.62)} />} onPress={onPicture} />
        ) : (
          <PodAvatar name={name} src={picture} size={FACE} />
        )}
        <View style={styles.main}>
          <Text variant="displayM" numberOfLines={1} accessibilityRole="header">
            {name}
          </Text>
          <View style={styles.figures}>
            {figures.map((figure) => (
              <View key={figure.word} style={styles.figure} accessible accessibilityLabel={`${figure.value} ${figure.word}`}>
                <Text style={styles.value}>{figure.value}</Text>
                <Text variant="bodyS" color="textSecondary">
                  {figure.word}
                </Text>
              </View>
            ))}
          </View>
        </View>
      </View>
      {description ? (
        <Text variant="bodyS" color="textSecondary" style={styles.description}>
          {description}
        </Text>
      ) : null}
    </>
  );
}

/** "1 game", "48 games", as a figure. */
export function figure(value: number, word: string): { value: number; word: string } {
  return { value, word: value === 1 ? word : `${word}s` };
}

const useStyles = makeStyles(({ colors, space, type }) => ({
  head: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: space[1] },
  main: { flex: 1, minWidth: 0 },
  // As high as a figure before they are in, so the page doesn't move
  figures: { flexDirection: 'row', gap: 14, minHeight: 20, marginTop: 6 },
  figure: { flexDirection: 'row', alignItems: 'baseline', gap: space[1] },
  value: { fontFamily: type.statS.fontFamily, fontSize: 17, lineHeight: 20, color: colors.textPrimary, fontVariant: ['tabular-nums'] },
  description: { marginTop: space[3] },
}));
