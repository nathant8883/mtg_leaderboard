import { Avatar, avatarSrc } from '../ui';

interface PlayerAvatarProps {
  playerName: string;
  customAvatar?: string | null;
  picture?: string | null;
  size?: 'small' | 'medium' | 'large';
  className?: string;
}

/* The sizes screens were laid out around before v2, in px. */
const SIZES = { small: 40, medium: 48, large: 80 } as const;

/**
 * A player's face: their own picture, then their Google one, then their initial in a ring.
 * New screens use `Avatar` from the kit directly.
 */
function PlayerAvatar({ playerName, customAvatar, picture, size = 'medium', className }: PlayerAvatarProps) {
  return <Avatar name={playerName} src={avatarSrc(customAvatar, picture)} size={SIZES[size] ?? SIZES.medium} className={className} />;
}

export default PlayerAvatar;
