import React, { createContext, useContext, useEffect, useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import { deckApi, type PendingQuickDeck } from '../services/api';
import { meKey } from '../services/queryCache';
import { useAuth } from './AuthContext';

interface PendingDecksContextType {
  pendingCount: number;
  pendingDecks: PendingQuickDeck[];
  loading: boolean;
  refresh: () => Promise<void>;
}

const PendingDecksContext = createContext<PendingDecksContextType>({
  pendingCount: 0,
  pendingDecks: [],
  loading: false,
  refresh: async () => {},
});

export const usePendingDecks = () => useContext(PendingDecksContext);

interface PendingDecksProviderProps {
  children: React.ReactNode;
}

const NONE: PendingQuickDeck[] = [];

export const PendingDecksProvider: React.FC<PendingDecksProviderProps> = ({ children }) => {
  const { currentPlayer } = useAuth();
  const query = useQuery({
    queryKey: meKey(currentPlayer?.id, 'pending-decks'),
    queryFn: () => deckApi.getPending(),
    enabled: Boolean(currentPlayer),
  });
  const pendingDecks = (currentPlayer && query.data) || NONE;
  const { refetch } = query;

  const loadPendingDecks = useCallback(async () => {
    if (!currentPlayer) return;
    await refetch();
  }, [currentPlayer, refetch]);

  // Listen for custom events that indicate decks may have changed
  useEffect(() => {
    const handleRefresh = () => {
      loadPendingDecks();
    };

    window.addEventListener('refreshPendingDecks', handleRefresh);
    window.addEventListener('podSwitched', handleRefresh);

    return () => {
      window.removeEventListener('refreshPendingDecks', handleRefresh);
      window.removeEventListener('podSwitched', handleRefresh);
    };
  }, [loadPendingDecks]);

  return (
    <PendingDecksContext.Provider
      value={{
        pendingCount: pendingDecks.length,
        pendingDecks,
        loading: Boolean(currentPlayer) && query.isFetching,
        refresh: loadPendingDecks,
      }}
    >
      {children}
    </PendingDecksContext.Provider>
  );
};

export default PendingDecksContext;
