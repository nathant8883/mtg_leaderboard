import { FACING_GLYPH, type Facing } from '@podpal/core';
import Svg, { Path, Rect } from 'react-native-svg';

/** A way of facing as New game draws it: the phone, and an arrowhead toward each side that reads it. */
export function FacingGlyph({ facing, color }: { facing: Facing; color: string }) {
  const { width, height, strokeWidth, phone, arrows } = FACING_GLYPH;
  return (
    <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} fill="none" stroke={color} strokeWidth={strokeWidth}>
      <Rect x={phone.x} y={phone.y} width={phone.width} height={phone.height} rx={phone.rx} />
      <Path d={arrows[facing]} />
    </Svg>
  );
}
