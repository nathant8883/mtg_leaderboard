/**
 * Keeps a sheet listening after the control that was pressed is disabled or removed.
 *
 * When that happens the browser drops focus to the page, and the kit's sheet, which hears
 * Escape and Tab on its own panel, stops hearing them. Call this with any element inside the
 * sheet before the work starts, and the function it returns once the work is done: if focus
 * fell to the page meanwhile, it goes back to the sheet.
 */
export function holdFocus(inside: Element | null | undefined): () => void {
  const panel = inside?.closest<HTMLElement>('[role="dialog"]') ?? null;
  const back = () => {
    const active = document.activeElement;
    if (panel?.isConnected && (!active || active === document.body)) panel.focus({ preventScroll: true });
  };
  return () => {
    back();
    // And once more after the render that follows, which may disable the control in its turn
    requestAnimationFrame(back);
  };
}
