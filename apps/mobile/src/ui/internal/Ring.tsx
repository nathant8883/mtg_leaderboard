import { StyleSheet, View } from 'react-native';

/**
 * A ring drawn inside a box's edge without taking room in it, the way the design's
 * inset box shadows do. The parent sets the shape; pass the same radius here.
 */
export function Ring({ color, width = 1, radius }: { color: string; width?: number; radius: number }) {
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderColor: color, borderWidth: width, borderRadius: radius }]} />;
}
