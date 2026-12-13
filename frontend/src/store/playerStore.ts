import { create } from 'zustand';
import type { Track } from '../api/musicApi';

type RepeatMode = 'none' | 'all' | 'one';

interface Session {
  queue: Track[];
  currentTrackIndex: number;
  currentTime: number;
  isShuffle: boolean;
  isRepeat: RepeatMode;
  originalOrder: string[];
}

interface PlayerState extends Session {
  isPlaying: boolean;
  buffering: boolean;
  failed: boolean;
  userSeekTime: number | null;
  duration: number;
  sleepUntil: number | 'end' | null;
  panel: 'queue' | 'timer' | null;
  expanded: boolean;
  setSleepTimer: (seconds: number | 'end' | null) => void;
  stopAndClose: () => void;
  playTrack: (track: Track, collection?: Track[]) => void;
  playList: (tracks: Track[], shuffle?: boolean) => void;
  enqueue: (track: Track, next?: boolean) => void;
  move: (from: number, to: number) => void;
  remove: (index: number) => void;
  clearUpcoming: () => void;
  togglePlay: () => void;
  setIsPlaying: (playing: boolean) => void;
  nextTrack: () => void;
  prevTrack: (forcePrevious?: boolean) => void;
  seekTo: (time: number) => void;
  setDuration: (duration: number) => void;
  toggleShuffle: () => void;
  toggleRepeat: () => void;
}

function shuffled<T>(items: T[]) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

const empty: Session = {
  queue: [], currentTrackIndex: -1, currentTime: 0,
  isShuffle: false, isRepeat: 'none', originalOrder: [],
};

const key = 'sonexa:playback:v1';
const positionKey = key + ':position';

function restore(): Session {
  try {
    const saved: Session = JSON.parse(localStorage.getItem(key) || 'null');
    if (Array.isArray(saved?.queue) && Number.isInteger(saved.currentTrackIndex) && saved.queue[saved.currentTrackIndex] &&
        saved.queue.every(t => typeof t?.id === 'string' && typeof t.title === 'string' && t.user) &&
        Number.isFinite(saved.currentTime) && saved.currentTime >= 0 &&
        Array.isArray(saved.originalOrder) && ['none', 'one', 'all'].includes(saved.isRepeat)) {
      const { queue, currentTrackIndex, currentTime, isRepeat, originalOrder } = saved;
      const checkpoint = localStorage.getItem(positionKey);
      let position = currentTime;
      if (checkpoint) {
        try {
          const { id, time } = JSON.parse(checkpoint);
          if (id === queue[currentTrackIndex].id && Number.isFinite(time) && time >= 0) position = time;
        } catch { /* Keep the last complete session. */ }
      }
      return {
        queue, currentTrackIndex, isRepeat, originalOrder, isShuffle: saved.isShuffle === true,
        currentTime: position,
      };
    }
  } catch { /* Storage can be disabled. */ }
  return empty;
}

const initial = restore();
const restart = { currentTime: 0, userSeekTime: 0, isPlaying: true, failed: false };

export const usePlayerStore = create<PlayerState>((set, get) => ({
  ...initial,
  isPlaying: false,
  buffering: false,
  failed: false,
  userSeekTime: initial.currentTime || null,
  duration: initial.queue[initial.currentTrackIndex]?.duration || 0,
  sleepUntil: null,
  panel: null,
  expanded: false,

  setSleepTimer: seconds => set({
    sleepUntil: typeof seconds === 'number' ? Date.now() + seconds * 1000 : seconds,
    panel: null,
  }),
  stopAndClose: () => set({
    ...empty, isPlaying: false, userSeekTime: null, duration: 0, sleepUntil: null,
    panel: null, expanded: false, buffering: false, failed: false,
  }),
  playTrack: (track, collection) => {
    const { queue, originalOrder, isShuffle } = get();
    if (collection) {
      const unique = [...new Map(collection.map(item => [item.id, item])).values()];
      const index = unique.findIndex(item => item.id === track.id);
      if (index < 0) unique.push(track);
      const ordered = isShuffle ? [track, ...shuffled(unique.filter(item => item.id !== track.id))] : unique;
      set({
        queue: ordered,
        originalOrder: unique.map(item => item.id),
        currentTrackIndex: ordered.findIndex(item => item.id === track.id),
        ...restart,
      });
      return;
    }
    const index = queue.findIndex(item => item.id === track.id);
    if (index === -1) {
      set({ queue: [...queue, track], originalOrder: [...originalOrder, track.id], currentTrackIndex: queue.length, ...restart });
    } else {
      set({ currentTrackIndex: index, ...restart });
    }
  },
  playList: (tracks, shuffle = false) => {
    if (!tracks.length) return;
    const queue = [...new Map(tracks.map(track => [track.id, track])).values()];
    set({
      isShuffle: shuffle, isRepeat: 'none', originalOrder: queue.map(track => track.id),
      queue: shuffle ? shuffled(queue) : queue, currentTrackIndex: 0, ...restart,
    });
  },
  enqueue: (track, next = false) => {
    const { queue, currentTrackIndex, originalOrder } = get();
    if (currentTrackIndex < 0) {
      set({ queue: [track], originalOrder: [track.id], currentTrackIndex: 0, isPlaying: false });
      return;
    }
    const active = queue[currentTrackIndex];
    if (active.id === track.id) return;
    const updated = queue.filter(t => t.id !== track.id);
    const index = updated.indexOf(active);
    updated.splice(next ? index + 1 : updated.length, 0, track);
    set({ queue: updated, currentTrackIndex: index, originalOrder: [...new Set([...originalOrder, track.id])] });
  },
  move: (from, to) => {
    const { queue, currentTrackIndex } = get();
    if (Math.min(from, to) <= currentTrackIndex || !queue[from] || !queue[to]) return;
    const updated = [...queue];
    updated.splice(to, 0, ...updated.splice(from, 1));
    set({ queue: updated });
  },
  remove: index => {
    const { queue, currentTrackIndex } = get();
    if (index <= currentTrackIndex || !queue[index]) return;
    set({
      queue: queue.filter((_, i) => i !== index),
      originalOrder: get().originalOrder.filter(id => id !== queue[index].id),
    });
  },
  clearUpcoming: () => set(state => {
    const queue = state.queue.slice(0, state.currentTrackIndex + 1);
    return { queue, originalOrder: queue.map(track => track.id) };
  }),
  togglePlay: () => get().setIsPlaying(!get().isPlaying),
  setIsPlaying: playing => {
    if (get().currentTrackIndex >= 0) set({ isPlaying: playing, buffering: false, failed: false });
  },
  nextTrack: () => {
    const { queue, currentTrackIndex, isRepeat, isShuffle } = get();
    if (!queue.length) return;
    if (currentTrackIndex + 1 < queue.length) {
      set({ currentTrackIndex: currentTrackIndex + 1, ...restart });
    } else if (isRepeat === 'all') {
      const next = isShuffle ? shuffled(queue) : queue;
      if (isShuffle && next.length > 1 && next[0] === queue[currentTrackIndex]) next.push(next.shift()!);
      set({ queue: next, currentTrackIndex: 0, ...restart });
    } else {
      set({ ...restart, isPlaying: false, buffering: false });
    }
  },
  prevTrack: (forcePrevious = false) => {
    const { currentTime, currentTrackIndex, isRepeat, queue } = get();
    if (!queue.length) return;
    if (!forcePrevious && currentTime > 3) return get().seekTo(0);
    const previous = currentTrackIndex > 0 ? currentTrackIndex - 1 : isRepeat === 'all' ? queue.length - 1 : 0;
    set({ currentTrackIndex: previous, ...restart });
  },
  seekTo: time => {
    const position = Math.max(0, Math.min(time, get().duration || Infinity));
    if (Number.isFinite(position)) set({ currentTime: position, userSeekTime: position });
  },
  setDuration: duration => set({ duration }),
  toggleShuffle: () => {
    const { queue, currentTrackIndex, isShuffle } = get();
    const start = currentTrackIndex + 1;
    const upcoming = queue.slice(start);
    if (!isShuffle) {
      set({ isShuffle: true, originalOrder: queue.map(t => t.id), queue: [...queue.slice(0, start), ...shuffled(upcoming)] });
    } else {
      const order = new Map(get().originalOrder.map((id, i) => [id, i]));
      upcoming.sort((a, b) => (order.get(a.id) ?? Infinity) - (order.get(b.id) ?? Infinity));
      set({ isShuffle: false, queue: [...queue.slice(0, start), ...upcoming] });
    }
  },
  toggleRepeat: () => set(({ isRepeat }) => ({
    isRepeat: isRepeat === 'none' ? 'all' : isRepeat === 'all' ? 'one' : 'none',
  })),
}));

function saveSession() {
  const { queue, currentTrackIndex, currentTime, isShuffle, isRepeat, originalOrder } = usePlayerStore.getState();
  try {
    localStorage.removeItem(positionKey);
    if (!queue.length) localStorage.removeItem(key);
    else if (queue[currentTrackIndex]) {
      const tracks = queue.map(({ id, user, title, artwork, duration, genre }) => ({
        id, title, artwork, duration, genre,
        user: { name: user?.name, username: user?.username, artwork: user?.artwork },
      }));
      localStorage.setItem(key, JSON.stringify({ queue: tracks, currentTrackIndex, currentTime, isShuffle, isRepeat, originalOrder }));
    }
  } catch { /* Playback still works without persistent storage. */ }
}

function savePosition(state: PlayerState) {
  const track = state.queue[state.currentTrackIndex];
  if (!track) return;
  try {
    localStorage.setItem(positionKey, JSON.stringify({ id: track.id, time: state.currentTime }));
  } catch { /* Storage may be unavailable. */ }
}

usePlayerStore.subscribe((state, previous) => {
  if (state.queue !== previous.queue || state.currentTrackIndex !== previous.currentTrackIndex ||
      state.isRepeat !== previous.isRepeat || state.isShuffle !== previous.isShuffle) {
    saveSession();
  } else if (state.isPlaying !== previous.isPlaying ||
      (state.userSeekTime !== null && state.userSeekTime !== previous.userSeekTime) ||
      Math.floor(state.currentTime / 5) !== Math.floor(previous.currentTime / 5)) {
    savePosition(state);
  }
});
window.addEventListener('pagehide', () => {
  const state = usePlayerStore.getState();
  if (state.isPlaying) savePosition(state);
});
