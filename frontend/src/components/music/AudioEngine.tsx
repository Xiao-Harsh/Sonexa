import { useMediaControls } from '../../hooks/useMediaControls';
import { apiBaseUrl } from '../../api/baseUrl';
import { useEffect, useLayoutEffect, useRef } from 'react';
import type { Track } from '../../api/musicApi';
import { usePlayerStore } from '../../store/playerStore';
import { useLibraryStore } from '../../store/libraryStore';
import { useAuthStore } from '../../store/authStore';
import { playbackFailure, useToastStore } from '../../store/toastStore';

const getStreamCandidates = (track: Track): string[] => {
  const id = encodeURIComponent(track.id);
  const candidates: string[] = [];

  // 1. Backend stream route (with fallback to healthy node)
  candidates.push(`${apiBaseUrl}/music/track/${id}/stream`);

  // 2. Direct Audius official stream redirect
  candidates.push(`https://api.audius.co/v1/tracks/${id}/stream?app_name=MyWebMusicPlayer`);

  // 3. Direct track stream url if present in track metadata
  if (track.stream?.url?.startsWith('https://')) {
    candidates.push(track.stream.url);
  }

  // 4. Any direct mirror stream URLs if available
  if (track.stream?.mirrors && Array.isArray(track.stream.mirrors)) {
    track.stream.mirrors.forEach((mirror) => {
      if (typeof mirror === 'string' && mirror.startsWith('https://') && track.stream?.url) {
        try {
          const originalUrl = new URL(track.stream.url);
          const mirrorUrl = new URL(mirror);
          originalUrl.protocol = mirrorUrl.protocol;
          originalUrl.host = mirrorUrl.host;
          candidates.push(originalUrl.toString());
        } catch {
          // Ignore malformed mirror URLs
        }
      }
    });
  }

  return [...new Set(candidates)].slice(0, 6);
};

function applySeek(audio: HTMLAudioElement) {
  const { userSeekTime } = usePlayerStore.getState();
  if (userSeekTime === null || !audio.readyState || audio.error) return;
  const end = Number.isFinite(audio.duration) ? audio.duration : Infinity;
  const position = Math.min(userSeekTime, end);
  if (Math.abs(position - audio.currentTime) > 0.01) audio.currentTime = position;
  usePlayerStore.setState({ userSeekTime: null, currentTime: position });
}

export const AudioEngine = () => {
  const audioRef = useRef<HTMLAudioElement>(null);
  const failures = useRef(0);
  const track = usePlayerStore(state => state.queue[state.currentTrackIndex]);
  const isPlaying = usePlayerStore(state => state.isPlaying);
  const userSeekTime = usePlayerStore(state => state.userSeekTime);
  useMediaControls();
  const sleepUntil = usePlayerStore(s => s.sleepUntil);
  const { setSleepTimer, setIsPlaying, setDuration, nextTrack } = usePlayerStore.getState();

  useEffect(() => {
    if (typeof sleepUntil !== 'number') return;
    const timeout = setTimeout(() => {
      setIsPlaying(false);
      setSleepTimer(null);
    }, Math.max(0, sleepUntil - Date.now()));
    return () => clearTimeout(timeout);
  }, [sleepUntil, setSleepTimer, setIsPlaying]);

  useLayoutEffect(() => {
    const audio = audioRef.current;
    if (!audio || !track) {
      failures.current = 0;
      return;
    }

    const sources = getStreamCandidates(track);
    let index = 0;
    let logged = false;
    let fade: ReturnType<typeof setInterval> | undefined;
    // Keep the brief entrance ramp independent of device sound controls.
    const fadeIn = () => {
      clearInterval(fade);
      const started = performance.now();
      fade = setInterval(() => {
        const fraction = Math.min(1, (performance.now() - started) / 150);
        audio.volume = fraction;
        if (fraction === 1) clearInterval(fade);
      }, 16);
    };
    setDuration(track.duration || 0);
    audio.src = sources[index];

    const onPlaying = () => {
      const alerts = useToastStore.getState();
      if (alerts.failure?.kind === 'playback') alerts.dismiss();
      usePlayerStore.setState({ buffering: false, failed: false });
      if (audio.volume < 1) fadeIn();
      failures.current = 0;
      if (!logged && useAuthStore.getState().isAuthenticated) {
        logged = true;
        void useLibraryStore.getState().logHistory(track);
      }
    };

    const onError = () => {
      const state = usePlayerStore.getState();
      if (!audio.error || !state.isPlaying || state.queue[state.currentTrackIndex] !== track) return;
      if (++index < sources.length) {
        clearInterval(fade);
        const position = state.userSeekTime ?? (audio.currentTime || state.currentTime);
        usePlayerStore.setState({ userSeekTime: position, buffering: true });
        audio.src = sources[index];
        audio.volume = 0;
        startPlayback(audio);
        return;
      }
      if (++failures.current >= state.queue.length || !navigator.onLine ||
          (state.currentTrackIndex === state.queue.length - 1 && state.isRepeat !== 'all')) {
        playbackFailure('Unable to play ' + track.title, () => usePlayerStore.getState().playTrack(track));
        failures.current = 0;
        index = 0;
        audio.src = sources[0];
        usePlayerStore.setState({ isPlaying: false, failed: true, buffering: false, userSeekTime: state.currentTime });
      } else {
        nextTrack();
      }
    };

    audio.addEventListener('playing', onPlaying);
    audio.addEventListener('error', onError);
    return () => {
      clearInterval(fade);
      audio.removeEventListener('playing', onPlaying);
      audio.removeEventListener('error', onError);
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    };
  }, [track, nextTrack, setDuration]);

  useLayoutEffect(() => {
    const audio = audioRef.current;
    if (!audio || !track) return;
    if (!isPlaying) {
      usePlayerStore.setState({ buffering: false });
      audio.pause();
      return;
    }
    usePlayerStore.setState({ buffering: true });
    if (audio.error) {
      usePlayerStore.setState({ userSeekTime: usePlayerStore.getState().currentTime });
      audio.load();
    }
    audio.volume = 0;
    startPlayback(audio);
  }, [track, isPlaying]);

  useLayoutEffect(() => {
    const audio = audioRef.current;
    if (!audio || userSeekTime === null) return;
    applySeek(audio);
  }, [userSeekTime]);

  return (
    <audio
      ref={audioRef}
      onLoadedMetadata={({ currentTarget }) => applySeek(currentTarget)}
      onPause={({ currentTarget }) => {
        if (currentTarget.paused && !currentTarget.ended && !currentTarget.error &&
            currentTarget.readyState > 0 && usePlayerStore.getState().isPlaying) setIsPlaying(false);
      }}
      onSeeked={({ currentTarget }) => {
        if (!currentTarget.seeking && usePlayerStore.getState().userSeekTime === null) {
          usePlayerStore.setState({ currentTime: currentTarget.currentTime, buffering: false });
        }
      }}
      onWaiting={() => {
        if (usePlayerStore.getState().isPlaying) usePlayerStore.setState({ buffering: true });
      }}
      onTimeUpdate={({ currentTarget }) => {
        if (currentTarget.readyState > 0 && !currentTarget.ended && !currentTarget.error &&
            !currentTarget.seeking && usePlayerStore.getState().userSeekTime === null) {
          usePlayerStore.setState({ currentTime: currentTarget.currentTime });
        }
      }}
      onDurationChange={({ currentTarget }) => {
        if (Number.isFinite(currentTarget.duration)) setDuration(currentTarget.duration);
      }}
      onEnded={({ currentTarget }) => {
        const state = usePlayerStore.getState();
        if (!state.isPlaying) return;
        if (state.sleepUntil === 'end') {
          setSleepTimer(null);
          setIsPlaying(false);
          state.seekTo(0);
          return;
        }
        if (state.isRepeat !== 'one') nextTrack();
        const next = usePlayerStore.getState();
        if (next.isPlaying && next.queue[next.currentTrackIndex] === track) {
          currentTarget.currentTime = 0;
          startPlayback(currentTarget);
        }
      }}
      preload="metadata"
    />
  );
};

function startPlayback(audio: HTMLAudioElement) {
  const source = audio.src;
  audio.play().catch(error => {
    // Media errors go through the source fallback handler.
    if (!usePlayerStore.getState().isPlaying || audio.src !== source || audio.error || error.name === 'AbortError') return;
    usePlayerStore.setState({ isPlaying: false, failed: true, buffering: false });
    playbackFailure('Playback interrupted. Press play to retry.');
  });
}
