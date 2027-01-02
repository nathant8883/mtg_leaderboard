/** The code of a join link that has been opened, kept on the device until it has been used: through signing in, or making an account. */

/** The device's key-value store, as much of it as this needs. */
export interface CodeStore {
  getItemSync: (key: string) => string | null;
  setItemSync: (key: string, value: string) => void;
  removeItemSync: (key: string) => unknown;
}

const KEY = 'podpal.join_code';

export function createHeldCode(store: CodeStore) {
  const listeners = new Set<() => void>();
  // Counts the links opened, so the same code opened again is used again
  let opened = 0;
  return {
    opened: () => opened,
    get: (): string | null => store.getItemSync(KEY) || null,
    keep(code: string) {
      store.setItemSync(KEY, code);
      opened += 1;
      listeners.forEach((listener) => listener());
    },
    /** Done with `code`; one opened since stays. */
    clear(code: string) {
      if (store.getItemSync(KEY) === code) store.removeItemSync(KEY);
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

/** What to say when joining by link was refused. 422: too short or too long to be any pod's code. */
export function joinRefusal(status: number | undefined, reason: string): string {
  return status === 404 || status === 422 ? 'No pod has this code' : reason;
}
