import type { ProfileFavorite } from '@podpal/core';
import type { StyleProp, ViewStyle } from 'react-native';

import { Figures, ManaPips } from '@/ui';

/** A player's favourite colour and identity: the mana symbols and the name */
export function FavoriteFigures({ favorites, style }: { favorites: readonly ProfileFavorite[]; style?: StyleProp<ViewStyle> }) {
  return (
    <Figures
      style={style}
      columns={2}
      items={favorites.map((favorite) => ({
        key: favorite.key,
        label: favorite.label,
        value: favorite.name,
        lead: <ManaPips colors={favorite.colors} size={18} />,
      }))}
    />
  );
}
