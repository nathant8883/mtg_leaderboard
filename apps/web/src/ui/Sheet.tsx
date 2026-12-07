import { useEffect, useId, useRef, useState, type HTMLAttributes, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useInRouterContext, useLocation } from 'react-router-dom';

import { cx } from './internal/cx';

/*
 * Back closes a sheet. An open sheet puts one entry on the browser's history; going back
 * removes that entry and the sheet with it, and closing the sheet any other way takes the
 * entry away again. The entry copies the page's own history state, so the router sees the
 * same page before and after.
 */
const HISTORY_KEY = 'ppSheet';

/** Open sheets by id, with how to close each. */
const openSheets = new Map<string, () => void>();
let listening = false;

function sheetOnTop(): string | null {
  const state: unknown = window.history.state;
  if (state && typeof state === 'object' && HISTORY_KEY in state) {
    const id = (state as Record<string, unknown>)[HISTORY_KEY];
    return typeof id === 'string' ? id : null;
  }
  return null;
}

function onPopState() {
  const top = sheetOnTop();
  // Back left a sheet's entry: close the sheets that are no longer on top
  for (const [id, close] of [...openSheets]) {
    if (id !== top) close();
  }
  // Landed on the entry of a sheet that has since closed (it was left by a link): step over it
  if (top && !openSheets.has(top)) window.history.back();
}

function enterHistory(id: string, close: () => void) {
  if (!listening) {
    window.addEventListener('popstate', onPopState);
    listening = true;
  }
  openSheets.set(id, close);
  if (sheetOnTop() !== id) {
    const state: unknown = window.history.state;
    window.history.pushState({ ...(state && typeof state === 'object' ? state : {}), [HISTORY_KEY]: id }, '');
  }
}

function leaveHistory(id: string) {
  openSheets.delete(id);
  // After the current work: a sheet that re-opens at once keeps its entry, and a link that has
  // already moved on has put its own entry on top, which must stay.
  window.setTimeout(() => {
    if (!openSheets.has(id) && sheetOnTop() === id) window.history.back();
  }, 0);
}

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function focusable(root: HTMLElement): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((node) => node.getClientRects().length > 0);
}

/** A sheet does not outlive its page: following a link inside it closes it. */
function CloseOnNavigate({ onClose }: { onClose: () => void }) {
  const { key } = useLocation();
  const openedAt = useRef(key);
  useEffect(() => {
    if (key !== openedAt.current) onClose();
  }, [key, onClose]);
  return null;
}

export interface SheetProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
  open: boolean;
  /** Called on a tap outside, on Escape, on back, and on the grabber. Set `open` to false in it. */
  onClose: () => void;
  /** The sheet's heading. Without it, name the sheet with `label`. */
  title?: ReactNode;
  /** Names the sheet for screen readers when it has no `title`. */
  label?: string;
  /** Whether going back closes the sheet. Default true. */
  closeOnBack?: boolean;
  /**
   * Draws the sheet in place inside its positioned parent, always open, without the overlay
   * behaviour, the focus trap or the history entry. For previews such as the kit gallery.
   */
  inline?: boolean;
  children?: ReactNode;
}

/**
 * A bottom sheet over a dimmed page. Closes on a tap outside, on Escape, on back and when a
 * link inside it is followed; keeps focus inside while it is open and gives it back afterwards;
 * holds the page still behind it.
 */
export function Sheet({ open, onClose, title, label, closeOnBack = true, inline, className, children, ...rest }: SheetProps) {
  const id = useId();
  const inRouter = useInRouterContext();
  const titleId = `${id}-title`;
  const panel = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // Stays drawn while it slides away
  const [drawn, setDrawn] = useState(open);
  if (open && !drawn) setDrawn(true);
  const closing = drawn && !open;

  useEffect(() => {
    if (!closing) return;
    // The slide normally ends it; this is for when no animation runs
    const timer = window.setTimeout(() => setDrawn(false), 400);
    return () => window.clearTimeout(timer);
  }, [closing]);

  // Focus goes in on open and back where it was on close
  useEffect(() => {
    if (!open || inline) return;
    const before = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const node = panel.current;
    if (node && !node.contains(document.activeElement)) {
      const wanted = node.querySelector<HTMLElement>('[autofocus], [data-autofocus]');
      (wanted ?? node).focus({ preventScroll: true });
    }
    return () => {
      if (before && before.isConnected) before.focus({ preventScroll: true });
    };
  }, [open, inline]);

  // The page behind does not scroll
  useEffect(() => {
    if (!open || inline) return;
    const { body } = document;
    const before = body.style.overflow;
    body.style.overflow = 'hidden';
    return () => {
      body.style.overflow = before;
    };
  }, [open, inline]);

  // Back closes it
  useEffect(() => {
    if (!open || inline || !closeOnBack) return;
    enterHistory(id, () => onCloseRef.current());
    return () => leaveHistory(id);
  }, [open, inline, closeOnBack, id]);

  if (!drawn && !inline) return null;

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (inline) return;
    if (event.key === 'Escape') {
      event.stopPropagation();
      onClose();
      return;
    }
    if (event.key !== 'Tab') return;
    const node = panel.current;
    if (!node) return;
    const stops = focusable(node);
    if (stops.length === 0) {
      event.preventDefault();
      node.focus();
      return;
    }
    const first = stops[0];
    const last = stops[stops.length - 1];
    const active = document.activeElement;
    if (event.shiftKey && (active === first || active === node)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const sheet = (
    <>
      {open && !inline && inRouter ? <CloseOnNavigate onClose={onClose} /> : null}
      <div
        className={cx('pp-sheet-overlay', closing && 'pp-sheet-overlay--closing', inline && 'pp-sheet-overlay--inline')}
        onClick={inline ? undefined : onClose}
        aria-hidden="true"
      />
      <div
        ref={panel}
        role="dialog"
        aria-modal={inline ? undefined : true}
        aria-labelledby={title != null ? titleId : undefined}
        aria-label={title != null ? undefined : label}
        tabIndex={-1}
        className={cx('pp-sheet', closing && 'pp-sheet--closing', inline && 'pp-sheet--inline', className)}
        onKeyDown={onKeyDown}
        onAnimationEnd={(event) => {
          if (closing && event.target === event.currentTarget) setDrawn(false);
        }}
        {...rest}
      >
        {inline ? (
          <span className="pp-sheet__grabber" aria-hidden="true" />
        ) : (
          <button type="button" className="pp-sheet__grabber" aria-label="Close" onClick={onClose} />
        )}
        {title != null ? (
          <h2 id={titleId} className="pp-sheet__title">
            {title}
          </h2>
        ) : null}
        <div className="pp-sheet__body">{children}</div>
      </div>
    </>
  );

  return inline ? sheet : createPortal(sheet, document.body);
}
