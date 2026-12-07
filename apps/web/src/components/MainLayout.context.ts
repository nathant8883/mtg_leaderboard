import { useOutletContext } from 'react-router-dom';

/** What the shell does for the pages inside it. */
export interface Shell {
  /** Opens the form that records a finished game. */
  recordGame: () => void;
  /** Opens the list of games waiting to sync. */
  openUnsynced: () => void;
  /** How many games are waiting to sync. */
  unsynced: number;
}

/** The shell, from any page rendered inside `MainLayout`. */
export function useShell(): Shell {
  return useOutletContext<Shell>();
}
