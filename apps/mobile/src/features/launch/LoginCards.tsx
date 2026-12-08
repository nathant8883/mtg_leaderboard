import { LAUNCH_EDGE, LAUNCH_EMBLEM, LAUNCH_GLOW, type LaunchScene, type PlacedLaunchCard } from '@podpal/core';
import { nightColors } from '@podpal/tokens';
import { useId } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, G, LinearGradient, Rect, Stop } from 'react-native-svg';

import { useTheme } from '@/theme';
import { Knot } from '@/ui';

/** The orange of the glow, the same in both themes */
const GLOW = nightColors.accent;

/** The tilted cards behind sign-in, glowing orange along one side, and the knot on its card */
export function LoginCards({ scene, width, height }: { scene: LaunchScene; width: number; height: number }) {
  const { colors, name } = useTheme();
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const night = name === 'night';
  const fillFrom = night ? colors.bgSunken : colors.bgSurface;
  const fillTo = night ? colors.bgSurface : colors.bgRaised;
  const { emblem, scale } = scene;
  const knot = LAUNCH_EMBLEM.knot * scale;

  const rect = (c: PlacedLaunchCard) => ({ x: -c.w / 2, y: -c.h / 2, width: c.w, height: c.h, rx: c.r, ry: c.r });

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants">
      <Svg width={width} height={height}>
        <Defs>
          {scene.cards.map((c) => {
            const line = { x1: c.from.x, y1: c.from.y, x2: c.to.x, y2: c.to.y };
            return [
              <LinearGradient key={`e${c.key}`} id={`${id}e${c.key}`} {...line}>
                <Stop offset={0} stopColor={colors.lineStrong} />
                <Stop offset={c.grey} stopColor={colors.lineStrong} />
                <Stop offset={1} stopColor={GLOW} />
              </LinearGradient>,
              <LinearGradient key={`g${c.key}`} id={`${id}g${c.key}`} {...line}>
                <Stop offset={c.grey} stopColor={GLOW} stopOpacity={0} />
                <Stop offset={1} stopColor={GLOW} />
              </LinearGradient>,
              <LinearGradient key={`f${c.key}`} id={`${id}f${c.key}`} {...line}>
                <Stop offset={0} stopColor={fillFrom} />
                <Stop offset={1} stopColor={fillTo} />
              </LinearGradient>,
            ];
          })}
        </Defs>
        {scene.cards.map((c) => (
          <G key={c.key} transform={`translate(${c.cx} ${c.cy}) rotate(${c.angle})`} opacity={c.opacity}>
            {LAUNCH_GLOW.map((layer, index) => (
              <Rect key={index} {...rect(c)} fill="none" stroke={`url(#${id}g${c.key})`} strokeWidth={layer.width * scale} opacity={layer.opacity} />
            ))}
            <Rect {...rect(c)} fill={`url(#${id}f${c.key})`} />
            <Rect {...rect(c)} fill="none" stroke={`url(#${id}e${c.key})`} strokeWidth={LAUNCH_EDGE * scale} />
          </G>
        ))}
        <Circle
          cx={emblem.cx}
          cy={emblem.cy}
          r={(LAUNCH_EMBLEM.ring / 2) * scale}
          fill="none"
          stroke={GLOW}
          strokeWidth={LAUNCH_EMBLEM.ringWidth * scale}
        />
      </Svg>
      <Knot size={knot} style={[styles.knot, { left: emblem.cx - knot / 2, top: emblem.cy - knot / 2 }]} />
    </View>
  );
}

const styles = StyleSheet.create({ knot: { position: 'absolute' } });
