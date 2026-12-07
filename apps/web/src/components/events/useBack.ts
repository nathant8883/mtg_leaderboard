import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';

/**
 * What a page's back button does: back to where the page was opened from, or, when it was
 * opened cold (a shared link, a reload), to `fallback`.
 */
export function useBack(fallback: string): () => void {
  const navigate = useNavigate();
  return useCallback(() => {
    // The router numbers its history entries; the first one of this visit is 0
    const index = (window.history.state as { idx?: number } | null)?.idx ?? 0;
    if (index > 0) navigate(-1);
    else navigate(fallback, { replace: true });
  }, [navigate, fallback]);
}
