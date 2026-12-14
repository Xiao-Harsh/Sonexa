import { useEffect } from 'react';
import { usePlayerStore } from '../store/playerStore';
import { useFavoriteAction } from './useFavoriteAction';

export function useKeyboardControls() {
  const toggleLike = useFavoriteAction();
  useEffect(() => {
    function handleKey(event: KeyboardEvent) {
      if (event.key.toLowerCase() === 'q' && !event.repeat && !event.ctrlKey && !event.metaKey &&
          !event.altKey && usePlayerStore.getState().panel === 'queue') {
        usePlayerStore.setState({ panel: null });
        return;
      }
      if (event.defaultPrevented || event.altKey || event.metaKey || event.ctrlKey ||
          document.querySelector('dialog[open], [data-search-modal]')) return;
      const state = usePlayerStore.getState();
      const track = state.queue[state.currentTrackIndex];
      if (!track) return;
      if (event.key === 'Escape') {
        usePlayerStore.setState({ expanded: false, panel: null });
        return;
      }
      const target = event.target as HTMLElement;
      if (target.isContentEditable || target.closest('input, textarea, select') ||
          (event.key === ' ' && target.closest('button, a'))) return;
      if (event.repeat && !event.key.startsWith('Arrow')) return;
      switch (event.key.toLowerCase()) {
        case ' ': state.togglePlay(); break;
        case 'arrowright':
          if (event.shiftKey) state.nextTrack();
          else state.seekTo(state.currentTime + 10);
          break;
        case 'arrowleft':
          if (event.shiftKey) state.prevTrack(true);
          else state.seekTo(state.currentTime - 10);
          break;
        case 'l': toggleLike(track); break;
        case 's': state.toggleShuffle(); break;
        case 'r': state.toggleRepeat(); break;
        case 'q': usePlayerStore.setState({ panel: 'queue' }); break;
        default: return;
      }
      event.preventDefault();
    }
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [toggleLike]);
}
