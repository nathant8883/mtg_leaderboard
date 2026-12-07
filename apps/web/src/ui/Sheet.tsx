import { useEffect, useId, useRef, useState, type HTMLAttributes, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useInRouterContext, useLocation } from 'react-router-dom';

import { cx } from './internal/cx';

/*
 * Back closes a sheet. While any sheet is open there is one entry for sheets on the browser's
 * history, however many are stacked. Going back leaves that entry and closes the top sheet; if
 * others are still open under it the entry is put back, so the next back closes the next one.
 * Closing the last sheet any other way takes the entry away again. The entry copies the page's
 * own history state, so the router sees the same page before and after.
 */
const HISTORY_KEY = 'ppSheet';

interface BackBound {
  id: string;
  close: () => void;
}

/** Sheets that back closes, in the order they opened. */
const backStack: BackBound[] = [];
let listening = false;
/** A history.back() of ours is on its way: the popstate it causes is not the person going back. */
let stepping = false;
let settleTimer: number | undefined;

function onSheetEntry(): boolean {
  const state: unknown = window.history.state;
  return Boolean(state && typeof state === 'object' && HISTORY_KEY in state);
}

function pushSheetEntry() {
  const state: unknown = window.history.state;
  window.history.pushState({ ...(state && typeof state === 'object' ? state : {}), [HISTORY_KEY]: true }, '');
}

/** Makes the history agree with the sheets: the entry is there exactly when one is open. */
function settle() {
  settleTimer = undefined;
  if (stepping) return;
  if (backStack.length > 0) {
    if (!onSheetEntry()) pushSheetEntry();
  } else if (onSheetEntry()) {
    // The last sheet closed some other way, or back landed on the entry of sheets that have
    // since closed (they were left by a link): step off it
    stepping = true;
    window.history.back();
  }
}

// A page reloaded with a sheet open comes back on the sheets' entry with no sheet: it is the page's own again
if (typeof window !== 'undefined' && onSheetEntry()) {
  const state = { ...(window.history.state as Record<string, unknown>) };
  delete state[HISTORY_KEY];
  window.history.replaceState(state, '');
}

/** After the current work, once: a sheet that re-opens at once, or hands over to another, keeps the entry. */
function settleSoon() {
  if (settleTimer === undefined) settleTimer = window.setTimeout(settle, 0);
}

function onPopState() {
  if (stepping) {
    stepping = false;
  } else if (backStack.length > 0 && !onSheetEntry()) {
    // The person went back: the top sheet closes, and only that one
    backStack.pop()?.close();
  }
  settle();
}

function enterHistory(id: string, close: () => void) {
  if (!listening) {
    window.addEventListener('popstate', onPopState);
    listening = true;
  }
  backStack.push({ id, close });
  settleSoon();
}

function leaveHistory(id: string) {
  const at = backStack.findIndex((bound) => bound.id === id);
  if (at >= 0) backStack.splice(at, 1);
  settleSoon();
}

/** Every open sheet, in the order they opened: the last is the one on top. */
interface OpenSheet {
  id: string;
  panel: () => HTMLElement | null;
  /** Where focus goes when it closes. */
  returnTo: HTMLElement | null;
}
const openSheets: OpenSheet[] = [];

function focusLost(): boolean {
  const active = document.activeElement;
  return !active || active === document.body || !active.isConnected;
}

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** What Tab stops at inside `root`, in order. A choice that is not the chosen one of its set (tabindex -1) is not a stop. */
function focusable(root: HTMLElement): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((node) => node.tabIndex >= 0 && node.getClientRects().length > 0);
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

export interface SheetActionsProps extends HTMLAttributes<HTMLDivElement> {
  /** One under the other, each the full width. Default: side by side, sharing the width. */
  stacked?: boolean;
}

/** The buttons at the foot of a sheet: two answers side by side, or a short column of them. */
export function SheetActions({ stacked, className, ...rest }: SheetActionsProps) {
  return <div className={cx('pp-sheet-actions', stacked && 'pp-sheet-actions--stacked', className)} {...rest} />;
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
  const returnTo = useRef<HTMLElement | null>(null);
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
    const node = panel.current;
    const active = document.activeElement;
    // Focus already inside (the effect running a second time under StrictMode): what was
    // pressed to open the sheet is still where focus goes back to
    if (!node?.contains(active)) returnTo.current = active instanceof HTMLElement && active !== document.body ? active : null;
    const entry: OpenSheet = { id, panel: () => panel.current, returnTo: returnTo.current };
    openSheets.push(entry);
    if (node && !node.contains(document.activeElement)) {
      const wanted = node.querySelector<HTMLElement>('[autofocus], [data-autofocus]');
      (wanted ?? node).focus({ preventScroll: true });
    }
    return () => {
      const at = openSheets.indexOf(entry);
      if (at >= 0) openSheets.splice(at, 1);
      // The panel as it is when the sheet closes, not as it was when it opened
      // eslint-disable-next-line react-hooks/exhaustive-deps
      const mine = panel.current;
      const active = document.activeElement;
      // Another sheet has taken focus already (a row here opened it): it keeps it, and gives
      // focus back to where this one would have
      const taker = openSheets.find((other) => other.panel()?.contains(active));
      if (taker) {
        if (!taker.returnTo || !taker.returnTo.isConnected || mine?.contains(taker.returnTo)) taker.returnTo = entry.returnTo;
        return;
      }
      if (!focusLost() && !mine?.contains(active)) return;
      const back = entry.returnTo;
      if (back && back.isConnected && !mine?.contains(back)) back.focus({ preventScroll: true });
      // What was pressed to open it is gone: the sheet under this one takes focus
      else openSheets[openSheets.length - 1]?.panel()?.focus({ preventScroll: true });
    };
  }, [open, inline, id]);

  // Focus that has fallen to the page (the control that was pressed was disabled or removed)
  // must not leave the sheet deaf: the top sheet still hears Escape and Tab
  useEffect(() => {
    if (!open || inline) return;
    const onDocumentKey = (event: globalThis.KeyboardEvent) => {
      if (event.defaultPrevented || !focusLost()) return;
      if (openSheets[openSheets.length - 1]?.id !== id) return;
      const node = panel.current;
      if (!node) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current();
      } else if (event.key === 'Tab') {
        event.preventDefault();
        const stops = focusable(node);
        (stops.length === 0 ? node : event.shiftKey ? stops[stops.length - 1] : stops[0]).focus();
      }
    };
    document.addEventListener('keydown', onDocumentKey);
    return () => document.removeEventListener('keydown', onDocumentKey);
  }, [open, inline, id]);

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
