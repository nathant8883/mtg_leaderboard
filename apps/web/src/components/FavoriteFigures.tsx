import type { ProfileFavorite } from '@podpal/core';

import { Figures, ManaPips } from '../ui';

/** A player's favourite colour and identity: the mana symbols and the name */
export function FavoriteFigures({ favorites, className }: { favorites: readonly ProfileFavorite[]; className?: string }) {
  return (
    <Figures
      className={className}
      columns={2}
      items={favorites.map((favorite) => ({
        key: favorite.key,
        label: favorite.label,
        value: (
          <span className="inline-flex items-center gap-2">
            <ManaPips colors={favorite.colors} />
            {favorite.name}
          </span>
        ),
      }))}
    />
  );
}
