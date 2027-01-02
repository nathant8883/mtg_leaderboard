import { qrPath } from '@podpal/core';
import { useMemo } from 'react';

/** A QR code, dark on light by night and by day: a scanner needs it that way round. */
export function PodQr({ text, label }: { text: string; label: string }) {
  const { side, d } = useMemo(() => qrPath(text), [text]);
  return (
    <svg className="home-pod__qr" viewBox={`0 0 ${side} ${side}`} shapeRendering="crispEdges" role="img" aria-label={label}>
      <path d={d} fill="currentColor" />
    </svg>
  );
}
