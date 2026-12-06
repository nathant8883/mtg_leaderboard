import { iconGrid, icons, iconStroke, type IconName } from '@podpal/tokens/icons';

export type { IconName };

interface IconProps {
  name: IconName;
  /** Width and height in px. */
  size?: number;
  strokeWidth?: number;
  className?: string;
  /** Names the icon for screen readers. Without it the icon is decorative. */
  title?: string;
}

/** One icon from the shared PodPal set, drawn inline. Its colour is the text colour around it. */
export function Icon({ name, size = iconGrid, strokeWidth = iconStroke.width, className, title }: IconProps) {
  return (
    <svg
      viewBox={`0 0 ${iconGrid} ${iconGrid}`}
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap={iconStroke.linecap}
      strokeLinejoin={iconStroke.linejoin}
      className={className}
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
    >
      {title ? <title>{title}</title> : null}
      {icons[name].map(([Tag, attrs], index) => (
        <Tag key={index} {...attrs} />
      ))}
    </svg>
  );
}
