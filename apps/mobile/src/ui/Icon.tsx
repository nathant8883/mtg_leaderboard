import { iconGrid, icons, iconStroke, type IconName } from '@podpal/tokens/icons';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { useTheme } from '@/theme';

export type { IconName };

const ELEMENTS = { path: Path, circle: Circle, rect: Rect } as const;

interface IconProps {
  name: IconName;
  /** Width and height. */
  size?: number;
  /** Defaults to the theme's primary text colour. */
  color?: string;
  strokeWidth?: number;
}

/** One icon from the shared PodPal set. */
export function Icon({ name, size = iconGrid, color, strokeWidth = iconStroke.width }: IconProps) {
  const { colors } = useTheme();
  return (
    <Svg
      width={size}
      height={size}
      viewBox={`0 0 ${iconGrid} ${iconGrid}`}
      // currentColor in the icon data (the stroke, and the fill of filled dots) resolves to this
      color={color ?? colors.textPrimary}
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap={iconStroke.linecap}
      strokeLinejoin={iconStroke.linejoin}
    >
      {icons[name].map(([tag, attrs], index) => {
        const Element = ELEMENTS[tag];
        return <Element key={index} {...attrs} />;
      })}
    </Svg>
  );
}
