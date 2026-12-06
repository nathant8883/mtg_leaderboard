import { cx } from './cx';

interface FillImageProps {
  src: string;
  alt?: string;
  onError: () => void;
  className?: string;
}

/** A picture that covers its positioned parent: commander art, photos. */
export function FillImage({ src, alt = '', onError, className }: FillImageProps) {
  return <img className={cx('pp-art-img', className)} src={src} alt={alt} loading="lazy" decoding="async" draggable={false} onError={onError} />;
}
