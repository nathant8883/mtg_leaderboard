/**
 * Things taken away with an Undo and no question first: hidden at once, asked of the server when
 * the toast goes. No React Native here, so it runs under vitest; `pendingDeletes` is the app's own.
 */

/** How long the toast stays, and so how long a request is held. */
export const HOLD_MS = 5000;

export interface Hold {
  /** What is hidden meanwhile. The first names the hold. */
  keys: readonly string[];
  message: string;
  /** What to say when the server refuses without a reason. */
  failed: string;
  run: () => Promise<unknown>;
  /** Once the server has done it, before the lists load again. */
  after?: () => Promise<unknown>;
  /** What else to put back, on Undo and when the server refuses. */
  undo?: () => void;
}

export interface HoldsDeps {
  show: (id: string, message: string, ms: number, onUndo: () => void) => void;
  dismiss: (id: string) => void;
  /** Loads the lists again. */
  reload: () => Promise<unknown>;
  refused: (problem: unknown, failed: string) => void;
}

export interface Holds {
  hold: (hold: Hold) => void;
  /** Sends everything still held, now. */
  sendAll: () => Promise<void>;
  hidden: () => ReadonlySet<string>;
  subscribe: (listener: () => void) => () => void;
}

export function createHolds({ show, dismiss, reload, refused }: HoldsDeps): Holds {
  const held = new Map<string, { hold: Hold; timer: ReturnType<typeof setTimeout> }>();
  /** Sent and waiting for the lists to load again: still hidden. */
  const sending = new Map<string, Hold>();
  let hidden: ReadonlySet<string> = new Set();
  const listeners = new Set<() => void>();

  const publish = () => {
    hidden = new Set([...[...held.values()].map((one) => one.hold), ...sending.values()].flatMap((one) => one.keys));
    listeners.forEach((listener) => listener());
  };

  const toastId = (id: string) => `held-${id}`;

  const send = async (id: string) => {
    const hold = held.get(id)?.hold;
    if (!hold) return;
    held.delete(id);
    sending.set(id, hold);
    try {
      await hold.run();
      await Promise.resolve(hold.after?.()).catch(() => undefined);
      await reload().catch(() => undefined);
    } catch (problem) {
      refused(problem, hold.failed);
      hold.undo?.();
    } finally {
      sending.delete(id);
      publish();
    }
  };

  return {
    hold(hold) {
      const id = hold.keys[0];
      if (held.has(id) || sending.has(id)) return;
      held.set(id, { hold, timer: setTimeout(() => void send(id), HOLD_MS) });
      show(toastId(id), hold.message, HOLD_MS, () => {
        const entry = held.get(id);
        // Already on its way: too late
        if (!entry) return;
        clearTimeout(entry.timer);
        held.delete(id);
        publish();
        hold.undo?.();
      });
      publish();
    },
    async sendAll() {
      await Promise.all(
        [...held.entries()].map(([id, entry]) => {
          clearTimeout(entry.timer);
          dismiss(toastId(id));
          return send(id);
        }),
      );
    },
    hidden: () => hidden,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
