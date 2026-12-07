import { rarityForTier, type TierLetter } from '@podpal/core';

import { makeStyles, useTheme } from '@/theme';
import { Chip } from '@/ui';

/**
 * A tier in its rarity colour: S mythic, A rare, B uncommon, C and D common. `badge` and
 * `pill` are the gem and the letter; `compact` is the gem in a square.
 */
export function TierBadge({
  tier,
  variant = 'badge',
  size = 'md',
}: {
  tier: TierLetter;
  variant?: 'badge' | 'pill' | 'compact';
  size?: 'sm' | 'md';
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  const label = `${tier} tier`;

  if (variant === 'compact') {
    return <Chip gem={rarityForTier(tier)} accessibilityLabel={label} style={size === 'sm' ? styles.squareSmall : styles.square} />;
  }
  return (
    <Chip gem={rarityForTier(tier)} accessibilityLabel={label} style={[styles.badge, size === 'sm' && styles.small]} labelStyle={{ color: colors.textPrimary }}>
      {tier}
    </Chip>
  );
}

const useStyles = makeStyles(({ space }) => ({
  badge: { alignSelf: 'flex-start' },
  small: { height: space[6], paddingHorizontal: space[2] },
  square: { width: space[8], height: space[8], paddingHorizontal: 0, justifyContent: 'center' },
  squareSmall: { width: space[6], height: space[6], paddingHorizontal: 0, justifyContent: 'center' },
}));
