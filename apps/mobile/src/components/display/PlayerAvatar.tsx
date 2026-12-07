import type { StyleProp, ViewStyle } from 'react-native';

import { Avatar } from '@/ui';

/** Some lists hand over a player's letter where a picture's address belongs; only an address is tried as a picture. */
const ADDRESS = /^(https?:|data:|file:|blob:|content:|asset:|\/)/i;

/**
 * A player's (or pod's) face: their own picture, then their profile picture, then their
 * initial in a ring. New screens use `Avatar` from the kit directly.
 */
export function PlayerAvatar({
  name,
  customAvatar,
  picture,
  size = 40,
  style,
}: {
  name: string;
  customAvatar?: string | null;
  picture?: string | null;
  /** The old avatar letter. The initial now comes from the name. */
  avatar?: string | null;
  size?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const photos = [customAvatar, picture].filter((url): url is string => !!url && ADDRESS.test(url));
  return <Avatar name={name} src={photos} size={size} style={style} />;
}
