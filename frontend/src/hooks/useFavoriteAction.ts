import { useCallback } from 'react';
import type { Track } from '../api/musicApi';
import { useAuthStore } from '../store/authStore';
import { toggleLike } from '../store/libraryStore';
import { usePlayerStore } from '../store/playerStore';
import { useSiteNavigate } from './useSiteNavigate';

export function useFavoriteAction() {
  const navigate = useSiteNavigate();
  return useCallback((track: Track) => {
    if (useAuthStore.getState().isAuthenticated) return toggleLike(track);
    usePlayerStore.setState({ expanded: false, panel: null });
    navigate('/login');
  }, [navigate]);
}
