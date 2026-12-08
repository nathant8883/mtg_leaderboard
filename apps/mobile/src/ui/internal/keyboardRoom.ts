/**
 * Room for the on-screen keyboard on Android, where the window runs edge to edge and is not
 * resized for it (iOS scroll views make the room themselves). Give it the ref of a view that
 * fills the screen's body and put `onLayout` and `style` on that view: it is padded by as much of it as the
 * keyboard covers, so a scroll inside it ends above the keyboard and Android brings the
 * focused field into view.
 */
import { useCallback, useEffect, useRef, useState, type ComponentRef, type RefObject } from 'react';
import { Keyboard, Platform, type View, type ViewStyle } from 'react-native';

export type ViewRef = ComponentRef<typeof View>;

export function useKeyboardRoom(ref: RefObject<ViewRef | null>): { onLayout: (() => void) | undefined; style: ViewStyle | null } {
  const keyboardTop = useRef<number | null>(null);
  const [room, setRoom] = useState(0);

  // The view's bottom edge does not move with its own padding, so this settles in one pass
  const measure = useCallback(() => {
    const top = keyboardTop.current;
    if (top == null) return;
    ref.current?.measureInWindow((_x, y, _width, height) => {
      if (keyboardTop.current === top) setRoom(Math.max(0, Math.round(y + height - top)));
    });
  }, [ref]);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const show = Keyboard.addListener('keyboardDidShow', (event) => {
      keyboardTop.current = event.endCoordinates.screenY;
      measure();
    });
    const hide = Keyboard.addListener('keyboardDidHide', () => {
      keyboardTop.current = null;
      setRoom(0);
    });
    return () => {
      show.remove();
      hide.remove();
    };
  }, [measure]);

  if (Platform.OS !== 'android') return { onLayout: undefined, style: null };
  // Measured again when the view is laid out: the tab bar steps aside as the keyboard comes up
  return { onLayout: measure, style: room > 0 ? { paddingBottom: room } : null };
}
