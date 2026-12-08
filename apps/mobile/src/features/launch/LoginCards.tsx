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
import { useId } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, G, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';

import { useTheme } from '@/theme';
import { Knot } from '@/ui';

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
  const { colors, name } = useTheme();
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const night = name === 'night';
  const face = night ? [colors.bgCanvas, colors.bgSurface] : [colors.bgSurface, colors.bgRaised];
  const shade = night ? 1 : 0.2;
  const { emblem, scale } = scene;
  const knot = LAUNCH_EMBLEM.knot * scale;
  const edge = LAUNCH_EDGE * scale;

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants">
      <Svg width={width} height={height}>
        <Defs>
          {scene.cards.map((c) => [
            <LinearGradient key={`f${c.key}`} id={`${id}f${c.key}`} {...along(c.sheenRun)}>
              <Stop offset={0} stopColor={face[0]} />
              <Stop offset={1} stopColor={face[c.sheen.strength > 0 ? 1 : 0]} />
            </LinearGradient>,
            <LinearGradient key={`s${c.key}`} id={`${id}s${c.key}`} {...along(c.sheenRun)}>
              {c.sheenStops.map((stop) => (
                <Stop key={stop.offset} offset={stop.offset} stopColor={colors.textTertiary} stopOpacity={stop.opacity} />
              ))}
            </LinearGradient>,
            <LinearGradient key={`e${c.key}`} id={`${id}e${c.key}`} {...along(c.glowRun)}>
              {c.edgeStops.map((stop) => (
                <Stop key={stop.offset} offset={stop.offset} stopColor={GLOW} stopOpacity={stop.opacity} />
              ))}
            </LinearGradient>,
            <LinearGradient key={`i${c.key}`} id={`${id}i${c.key}`} {...along(c.glowRun)}>
              {c.edgeStops.map((stop) => (
                <Stop key={stop.offset} offset={stop.offset} stopColor={LAUNCH_INKS.ember} stopOpacity={stop.opacity} />
              ))}
            </LinearGradient>,
            <RadialGradient key={`w${c.key}`} id={`${id}w${c.key}`} gradientUnits="userSpaceOnUse" cx={c.warmth.cx} cy={c.warmth.cy} r={c.warmth.r}>
              {LAUNCH_WARMTH.stops.map((stop) => (
                <Stop
                  key={stop.offset}
                  offset={stop.offset}
                  stopColor={LAUNCH_INKS.ember}
                  stopOpacity={stop.opacity * Math.min(1, c.glow.strength)}
                />
              ))}
            </RadialGradient>,
          ])}
        </Defs>
        {scene.cards.map((c) => {
          const glow = `url(#${id}e${c.key})`;
          return (
            <G key={c.key} transform={`translate(${c.cx} ${c.cy}) rotate(${c.angle})`}>
              {LAUNCH_SHADOW.map((band, index) => (
                <Rect
                  key={`s${index}`}
                  {...outline(c, (band.depth * scale) / 2)}
                  fill="none"
                  stroke="#000"
                  strokeWidth={band.depth * scale}
                  opacity={band.opacity * shade}
                />
              ))}
              <Rect {...outline(c)} fill={`url(#${id}f${c.key})`} />
              <Rect {...outline(c)} fill={`url(#${id}w${c.key})`} />
              {LAUNCH_GLOW.map((band, index) => (
                <Rect
                  key={`g${index}`}
                  {...outline(c, (-band.depth * scale) / 2)}
                  fill="none"
                  stroke={`url(#${id}i${c.key})`}
                  strokeWidth={band.depth * scale}
                  opacity={band.opacity}
                />
              ))}
              <Rect {...outline(c)} fill="none" stroke={`url(#${id}s${c.key})`} strokeWidth={edge} />
              <Rect {...outline(c)} fill="none" stroke={glow} strokeWidth={edge} />
            </G>
          );
        })}
        <Circle
          transform={`translate(${emblem.cx} ${emblem.cy}) rotate(${emblem.angle})`}
          cx={LAUNCH_EMBLEM.x * scale}
          cy={LAUNCH_EMBLEM.y * scale}
          r={(LAUNCH_EMBLEM.ring / 2) * scale}
          fill="none"
          stroke={GLOW}
          strokeWidth={LAUNCH_EMBLEM.ringWidth * scale}
        />
      </Svg>
      <Knot
        size={knot}
        style={[
          styles.knot,
          {
            left: emblem.cx - knot / 2,
            top: emblem.cy - knot / 2,
            transform: [{ rotate: `${emblem.angle}deg` }, { translateX: LAUNCH_EMBLEM.x * scale }, { translateY: LAUNCH_EMBLEM.y * scale }],
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({ knot: { position: 'absolute' } });
