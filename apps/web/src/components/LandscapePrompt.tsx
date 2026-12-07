import { Icon } from '../ui';

interface LandscapePromptProps {
  /**
   * Whether the orientation is successfully locked via Screen Orientation API.
   * When true, hides the prompt completely as the device is already locked to landscape.
   */
  isOrientationLocked?: boolean;
}

/**
 * Covers the tracker while the phone is upright: the table is laid out for a phone on its
 * side. Shown and hidden by a CSS media query (styles/play.css), so it follows the phone
 * with no JavaScript; the fallback for browsers that cannot lock the orientation.
 */
function LandscapePrompt({ isOrientationLocked = false }: LandscapePromptProps) {
  // If orientation is locked via API, don't show the prompt at all
  if (isOrientationLocked) {
    return null;
  }
  return (
    <div className="play-rotate">
      <Icon name="rotate" size={40} />
      <h2>Rotate your phone</h2>
    </div>
  );
}

export default LandscapePrompt;
