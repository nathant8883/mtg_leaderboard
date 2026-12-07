import type { CSSProperties } from 'react';
import { Toaster } from 'react-hot-toast';

/*
 * react-hot-toast styles its toasts from a style sheet of its own, outside the kit's layer, so
 * the kit's look is given to it as inline styles on the same token variables as `.pp-toast`.
 */
const LOOK: CSSProperties = {
  minHeight: 48,
  maxWidth: 'min(100%, 420px)',
  padding: '6px var(--space-4)',
  borderRadius: 'var(--radius-sm)',
  background: 'var(--color-text-primary)',
  boxShadow: 'none',
  color: 'var(--color-text-inverse)',
  font: '600 15px/20px var(--font-ui)',
};

const MARK = { primary: 'var(--color-text-inverse)', secondary: 'var(--color-text-primary)' };

/**
 * The app's toaster. Mount it once at the root: every `showToast`, and every older
 * `toast(…)` call, comes out in the kit's look, bottom centre above the tab bar.
 */
export function Toasts() {
  return (
    <Toaster
      position="bottom-center"
      containerStyle={{
        top: 'calc(env(safe-area-inset-top, 0px) + var(--space-4))',
        // Clear of the tab bar and of the disc that rises out of it
        bottom: 'calc(var(--pp-tabbar-height) + var(--space-8))',
      }}
      toastOptions={{
        style: LOOK,
        success: { iconTheme: MARK },
        error: { iconTheme: MARK },
      }}
    />
  );
}
