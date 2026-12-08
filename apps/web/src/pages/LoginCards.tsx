import {
  LAUNCH_EDGE,
  LAUNCH_EMBLEM,
  LAUNCH_GLOW,
  LAUNCH_INKS,
  LAUNCH_SHADOW,
  LAUNCH_WARMTH,
  type LaunchRun,
  type LaunchScene,
  type PlacedLaunchCard,
} from '@podpal/core';
import { themes } from '@podpal/tokens';
import { useId } from 'react';

import { useTheme } from '../theme';
import { Knot } from '../ui';

const GLOW = LAUNCH_INKS.glow;

/** A card's outline grown (or shrunk, for a negative `by`) by `by` all round, in its own frame */
const outline = (c: PlacedLaunchCard, by = 0) => ({
  x: -c.w / 2 - by,
  y: -c.h / 2 - by,
  width: c.w + by * 2,
  height: c.h + by * 2,
  rx: Math.max(0, c.r + by),
  ry: Math.max(0, c.r + by),
});

const along = (run: LaunchRun) => ({
  gradientUnits: 'userSpaceOnUse' as const,
  ...run,
});

/** The tilted cards behind sign-in: each with its shadow, its face, the orange glowing in from its lit edge, and the knot on its card */
export function LoginCards({ scene, width, height }: { scene: LaunchScene; width: number; height: number }) {
  const { resolved } = useTheme();
  const colors = themes[resolved];
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const night = resolved === 'night';
  const face = night ? [colors.bgCanvas, colors.bgSurface] : [colors.bgSurface, colors.bgRaised];
  const shade = night ? 1 : 0.2;
  const { emblem, scale } = scene;
  const knot = LAUNCH_EMBLEM.knot * scale;
  const edge = LAUNCH_EDGE * scale;

  return (
    <div className="play-login__cards" aria-hidden="true">
      <svg width={width} height={height}>
        <defs>
          {scene.cards.map((c) => [
            <linearGradient key={`f${c.key}`} id={`${id}f${c.key}`} {...along(c.sheenRun)}>
              <stop offset={0} stopColor={face[0]} />
              <stop offset={1} stopColor={face[c.sheen.strength > 0 ? 1 : 0]} />
            </linearGradient>,
            <linearGradient key={`s${c.key}`} id={`${id}s${c.key}`} {...along(c.sheenRun)}>
              {c.sheenStops.map((stop) => (
                <stop key={stop.offset} offset={stop.offset} stopColor={colors.textTertiary} stopOpacity={stop.opacity} />
              ))}
            </linearGradient>,
            <linearGradient key={`e${c.key}`} id={`${id}e${c.key}`} {...along(c.glowRun)}>
              {c.edgeStops.map((stop) => (
                <stop key={stop.offset} offset={stop.offset} stopColor={GLOW} stopOpacity={stop.opacity} />
              ))}
            </linearGradient>,
            <linearGradient key={`i${c.key}`} id={`${id}i${c.key}`} {...along(c.glowRun)}>
              {c.edgeStops.map((stop) => (
                <stop key={stop.offset} offset={stop.offset} stopColor={LAUNCH_INKS.ember} stopOpacity={stop.opacity} />
              ))}
            </linearGradient>,
            <radialGradient key={`w${c.key}`} id={`${id}w${c.key}`} gradientUnits="userSpaceOnUse" cx={c.warmth.cx} cy={c.warmth.cy} r={c.warmth.r}>
              {LAUNCH_WARMTH.stops.map((stop) => (
                <stop
                  key={stop.offset}
                  offset={stop.offset}
                  stopColor={LAUNCH_INKS.ember}
                  stopOpacity={stop.opacity * Math.min(1, c.glow.strength)}
                />
              ))}
            </radialGradient>,
          ])}
        </defs>
        {scene.cards.map((c) => {
          const glow = `url(#${id}e${c.key})`;
          return (
            <g key={c.key} transform={`translate(${c.cx} ${c.cy}) rotate(${c.angle})`}>
              {LAUNCH_SHADOW.map((band, index) => (
                <rect
                  key={`s${index}`}
                  {...outline(c, (band.depth * scale) / 2)}
                  fill="none"
                  stroke="#000"
                  strokeWidth={band.depth * scale}
                  opacity={band.opacity * shade}
                />
              ))}
              <rect {...outline(c)} fill={`url(#${id}f${c.key})`} />
              <rect {...outline(c)} fill={`url(#${id}w${c.key})`} />
              {LAUNCH_GLOW.map((band, index) => (
                <rect
                  key={`g${index}`}
                  {...outline(c, (-band.depth * scale) / 2)}
                  fill="none"
                  stroke={`url(#${id}i${c.key})`}
                  strokeWidth={band.depth * scale}
                  opacity={band.opacity}
                />
              ))}
              <rect {...outline(c)} fill="none" stroke={`url(#${id}s${c.key})`} strokeWidth={edge} />
              <rect {...outline(c)} fill="none" stroke={glow} strokeWidth={edge} />
            </g>
          );
        })}
        <circle
          transform={`translate(${emblem.cx} ${emblem.cy}) rotate(${emblem.angle})`}
          cx={LAUNCH_EMBLEM.x * scale}
          cy={LAUNCH_EMBLEM.y * scale}
          r={(LAUNCH_EMBLEM.ring / 2) * scale}
          fill="none"
          stroke={GLOW}
          strokeWidth={LAUNCH_EMBLEM.ringWidth * scale}
        />
      </svg>
      <Knot
        size={knot}
        className="play-login__knot"
        style={{
          left: emblem.cx - knot / 2,
          top: emblem.cy - knot / 2,
          transform: `rotate(${emblem.angle}deg) translate(${LAUNCH_EMBLEM.x * scale}px, ${LAUNCH_EMBLEM.y * scale}px)`,
        }}
      />
    </div>
  );
}
