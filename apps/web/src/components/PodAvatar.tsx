import { Avatar } from '../ui';

interface PodAvatarProps {
  podName: string;
  customImage?: string | null;
  size?: 'small' | 'medium' | 'large';
  className?: string;
}

/* The sizes screens were laid out around before v2, in px. */
const SIZES = { small: 40, medium: 48, large: 80 } as const;

/**
 * A pod's face: its picture, or its initial in a ring.
 * New screens use `Avatar` from the kit directly.
 */
function PodAvatar({ podName, customImage, size = 'medium', className }: PodAvatarProps) {
  return <Avatar name={podName} src={customImage} size={SIZES[size] ?? SIZES.medium} className={className} />;
}

export default PodAvatar;
