import { useEffect } from 'react';
import { usePlayerStore } from '../store/playerStore';

export function useMediaControls() {
  const track = usePlayerStore(s => s.queue[s.currentTrackIndex]);
  const playing = usePlayerStore(s => s.isPlaying);
  useEffect(() => {
    if (!track) return;
    const previous = document.title;
    document.title = [track.title, track.user?.name, 'Sonexa'].filter(Boolean).join(' – ');
    const session = navigator.mediaSession;
    if (session && window.MediaMetadata) {
      const src = track.artwork?.['480x480'] || track.artwork?.['150x150'];
      const metadata = { title: track.title, artist: track.user?.name || '' };
      try {
        session.metadata = new MediaMetadata({ ...metadata, artwork: src ? [{ src }] : [] });
      } catch {
        session.metadata = new MediaMetadata(metadata);
      }
    }
    return () => {
      document.title = previous;
      if (session) session.metadata = null;
    };
  }, [track]);

  useEffect(() => {
    if (navigator.mediaSession) navigator.mediaSession.playbackState = track ? (playing ? 'playing' : 'paused') : 'none';
  }, [playing, track]);

  useEffect(() => {
    const session = navigator.mediaSession;
    if (!session || !track) return;
    const get = usePlayerStore.getState;
    const handlers: [MediaSessionAction, MediaSessionActionHandler][] = [
      ['play', () => get().setIsPlaying(true)],
      ['pause', () => get().setIsPlaying(false)],
      ['stop', get().stopAndClose],
      ['nexttrack', get().nextTrack],
      ['previoustrack', () => get().prevTrack(true)],
      ['seekto', event => get().seekTo(event.seekTime ?? get().currentTime)],
      ['seekbackward', event => get().seekTo(get().currentTime - (event.seekOffset ?? 10))],
      ['seekforward', event => get().seekTo(get().currentTime + (event.seekOffset ?? 10))],
    ];
    const registered: MediaSessionAction[] = [];
    for (const [name, handler] of handlers) {
      try {
        session.setActionHandler(name, handler);
        registered.push(name);
      } catch { /* Some browsers support only a subset of media keys. */ }
    }
    return () => {
      registered.forEach(name => session.setActionHandler(name, null));
      session.playbackState = 'none';
    };
  }, [track]);
}
