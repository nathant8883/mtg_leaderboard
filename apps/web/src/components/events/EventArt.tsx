import { useState } from 'react';

/** A picture that covers its box, and leaves the box plain when it is missing or will not load. */
export function EventArt({ src, className }: { src: string | null | undefined; className?: string }) {
  const [failed, setFailed] = useState<string | null>(null);
  if (!src || failed === src) return null;
  return <img className={className} src={src} alt="" loading="lazy" decoding="async" draggable={false} onError={() => setFailed(src)} />;
}
