import { LAUNCH_EDGE, LAUNCH_EMBLEM, LAUNCH_GLOW, type LaunchScene, type PlacedLaunchCard } from '@podpal/core';
import { nightColors, themes } from '@podpal/tokens';
import { useId } from 'react';

import { useTheme } from '../theme';
import { Knot } from '../ui';

/** The orange of the glow, the same in both themes */
const GLOW = nightColors.accent;

/** The tilted cards behind sign-in, glowing orange along one side, and the knot on its card */
export function LoginCards({ scene, width, height }: { scene: LaunchScene; width: number; height: number }) {
  const { resolved } = useTheme();
  const colors = themes[resolved];
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const night = resolved === 'night';
  const fillFrom = night ? colors.bgSunken : colors.bgSurface;
  const fillTo = night ? colors.bgSurface : colors.bgRaised;
  const { emblem, scale } = scene;
  const knot = LAUNCH_EMBLEM.knot * scale;

  const rect = (c: PlacedLaunchCard) => ({ x: -c.w / 2, y: -c.h / 2, width: c.w, height: c.h, rx: c.r, ry: c.r });

  return (
    <div className="play-login__cards" aria-hidden="true">
      <svg width={width} height={height}>
        <defs>
          {scene.cards.map((c) => {
            const line = { x1: c.from.x, y1: c.from.y, x2: c.to.x, y2: c.to.y };
            return [
              <linearGradient key={`e${c.key}`} id={`${id}e${c.key}`} {...line}>
                <stop offset={0} stopColor={colors.lineStrong} />
                <stop offset={c.grey} stopColor={colors.lineStrong} />
                <stop offset={1} stopColor={GLOW} />
              </linearGradient>,
              <linearGradient key={`g${c.key}`} id={`${id}g${c.key}`} {...line}>
                <stop offset={c.grey} stopColor={GLOW} stopOpacity={0} />
                <stop offset={1} stopColor={GLOW} />
              </linearGradient>,
              <linearGradient key={`f${c.key}`} id={`${id}f${c.key}`} {...line}>
                <stop offset={0} stopColor={fillFrom} />
                <stop offset={1} stopColor={fillTo} />
              </linearGradient>,
            ];
          })}
        </defs>
        {scene.cards.map((c) => (
          <g key={c.key} transform={`translate(${c.cx} ${c.cy}) rotate(${c.angle})`} opacity={c.opacity}>
            {LAUNCH_GLOW.map((layer, index) => (
              <rect key={index} {...rect(c)} fill="none" stroke={`url(#${id}g${c.key})`} strokeWidth={layer.width * scale} opacity={layer.opacity} />
            ))}
            <rect {...rect(c)} fill={`url(#${id}f${c.key})`} />
            <rect {...rect(c)} fill="none" stroke={`url(#${id}e${c.key})`} strokeWidth={LAUNCH_EDGE * scale} />
          </g>
        ))}
        <circle
          cx={emblem.cx}
          cy={emblem.cy}
          r={(LAUNCH_EMBLEM.ring / 2) * scale}
          fill="none"
          stroke={GLOW}
          strokeWidth={LAUNCH_EMBLEM.ringWidth * scale}
        />
      </svg>
      <Knot size={knot} className="play-login__knot" style={{ left: emblem.cx - knot / 2, top: emblem.cy - knot / 2 }} />
    </div>
  );
}
