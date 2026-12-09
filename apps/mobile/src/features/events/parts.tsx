/** Small building blocks shared by the games and event screens. */
import type { EventDraftSet } from '@podpal/api-client';
import { Image } from 'expo-image';

import { useTheme } from '@/theme';

/** A set's symbol. They come as black glyphs, so they take the text colour. */
export function SetIcon({ set, size = 16 }: { set: Pick<EventDraftSet, 'icon_svg_uri' | 'name'>; size?: number }) {
  const { colors } = useTheme();
  return (
    <Image
      source={set.icon_svg_uri}
      style={{ width: size, height: size }}
      contentFit="contain"
      tintColor={colors.textPrimary}
      accessibilityLabel={set.name}
    />
  );
}
