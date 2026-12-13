import { useAuthStore } from './authStore';
import { create } from 'zustand';
import axiosClient from '../api/axiosClient';
import type { Track } from '../api/musicApi';
import { reportServerFailure } from './toastStore';

interface PlaylistTrack {
  id: number;
  audiusTrackId: string;
  title: string;
  artistName: string;
  durationSeconds: number;
  coverArtUrl?: string;
  position: number;
}

export interface Playlist {
  id: number;
  name: string;
  tracks: PlaylistTrack[];
  createdAt: string;
  updatedAt: string;
}

interface DbTrackPayload {
  audiusTrackId: string;
  title: string;
  artistName?: string;
  durationSeconds?: number;
  coverArtUrl?: string;
}

export const mapDbTrackToTrack = (dbTrack: DbTrackPayload): Track => {
  return {
    id: dbTrack.audiusTrackId,
    title: dbTrack.title,
    duration: dbTrack.durationSeconds || 0,
    genre: '',
    user: {
      name: dbTrack.artistName || 'Unknown Artist',
      username: '',
      artwork: {
        "150x150": dbTrack.coverArtUrl || '',
      }
    },
    artwork: {
      "150x150": dbTrack.coverArtUrl,
      "480x480": dbTrack.coverArtUrl,
    }
  };
};

function trackPayload(track: Track): DbTrackPayload {
  return {
    audiusTrackId: track.id,
    title: track.title,
    artistName: track.user?.name || 'Unknown Artist',
    durationSeconds: track.duration || 0,
    coverArtUrl: track.artwork?.['1000x1000'] || track.artwork?.['480x480'] ||
      track.artwork?.['150x150'] || track.user?.artwork?.['150x150'],
  };
}

interface LibraryState {
  favorites: Track[];
  playlists: Playlist[];
  currentPlaylist: Playlist | null;
  history: Track[];
  pendingRequests: number;
  undoRemoval: { playlistId?: number; run: () => void } | null;
  
  fetchFavorites: () => Promise<void>;
  likeTrack: (track: Track) => Promise<void>;
  unlikeTrack: (trackId: string) => Promise<void>;
  
  fetchPlaylists: () => Promise<void>;
  createPlaylist: (name: string) => Promise<Playlist | null>;
  renamePlaylist: (id: number, name: string) => Promise<boolean>;
  reorderPlaylist: (id: number, ids: string[]) => Promise<boolean>;
  updatePlaylist: (playlist: Playlist) => void;
  fetchPlaylistDetails: (id: number, signal: AbortSignal) => Promise<Playlist | null>;
  deletePlaylist: (id: number) => Promise<void>;
  
  addTrackToPlaylist: (playlistId: number, track: Track, index?: number) => Promise<boolean>;
  removeTrackFromPlaylist: (playlistId: number, trackId: string) => Promise<void>;
  
  fetchHistory: () => Promise<void>;
  logHistory: (track: Track) => Promise<void>;
}

export const useLibraryStore = create<LibraryState>((set, get) => ({
  favorites: [],
  playlists: [],
  currentPlaylist: null,
  history: [],
  pendingRequests: 0,
  undoRemoval: null,

  fetchFavorites: async () => {
    set(state => ({ pendingRequests: state.pendingRequests + 1 }));
    try {
      const response = await axiosClient.get('/library/favorites');
      if (response.data && response.data.success) {
        const mapped = (response.data.data || []).map(mapDbTrackToTrack);
        set({ favorites: mapped });
      }
    } catch (e) {
      console.error(e);
      reportServerFailure(e);
    } finally {
      set(state => ({ pendingRequests: Math.max(0, state.pendingRequests - 1) }));
    }
  },

  likeTrack: async (track) => {
    try {
      const response = await axiosClient.post('/library/favorites', trackPayload(track));
      if (response.data && response.data.success) {
        set({ favorites: [track, ...get().favorites.filter(t => t.id !== track.id)] });
      }
    } catch (e) {
      console.error(e);
      reportServerFailure(e);
    }
  },

  unlikeTrack: async (trackId) => {
    try {
      const response = await axiosClient.delete(`/library/favorites/${trackId}`);
      if (response.data && response.data.success) {
        const removed = get().favorites.find(t => t.id === trackId);
        if (removed) set({ undoRemoval: { run: () => {
          set({ undoRemoval: null });
          if (!get().favorites.some(t => t.id === trackId)) void get().likeTrack(removed);
        } } });
        set({ favorites: get().favorites.filter((t) => t.id !== trackId) });
      }
    } catch (e) {
      console.error(e);
      reportServerFailure(e);
    }
  },

  fetchPlaylists: async () => {
    set(state => ({ pendingRequests: state.pendingRequests + 1 }));
    try {
      const response = await axiosClient.get('/library/playlists');
      if (response.data && response.data.success) {
        set({ playlists: response.data.data || [] });
      }
    } catch (e) {
      console.error(e);
      reportServerFailure(e);
    } finally {
      set(state => ({ pendingRequests: Math.max(0, state.pendingRequests - 1) }));
    }
  },

  createPlaylist: async (name) => {
    try {
      const response = await axiosClient.post('/library/playlists', { name });
      if (response.data && response.data.success) {
        set({ playlists: [response.data.data, ...get().playlists] });
        return response.data.data;
      }
    } catch (e) {
      console.error(e);
      reportServerFailure(e);
    }
    return null;
  },

  updatePlaylist: playlist => set(state => ({
    playlists: state.playlists.map(p => p.id === playlist.id ? playlist : p),
    currentPlaylist: state.currentPlaylist?.id === playlist.id ? playlist : state.currentPlaylist,
  })),

  renamePlaylist: async (id, name) => {
    try {
      const { data } = await axiosClient.put('/library/playlists/' + id, { name });
      get().updatePlaylist(data.data);
      return true;
    } catch (e) {
      reportServerFailure(e);
      return false;
    }
  },

  reorderPlaylist: async (id, ids) => {
    try {
      const { data } = await axiosClient.put('/library/playlists/' + id + '/order', ids);
      get().updatePlaylist(data.data);
      return true;
    } catch (e) {
      reportServerFailure(e);
      return false;
    }
  },

  fetchPlaylistDetails: async (id, signal) => {
    set(state => ({ pendingRequests: state.pendingRequests + 1 }));
    try {
      const response = await axiosClient.get(`/library/playlists/${id}`, { signal });
      if (signal.aborted) return null;
      if (response.data && response.data.success) {
        const playlist = response.data.data;
        set({ currentPlaylist: playlist });
        return playlist;
      }
      return null;
    } catch (e) {
      if (signal.aborted) return null;
      console.error(e);
      reportServerFailure(e);
      return null;
    } finally {
      set(state => ({ pendingRequests: Math.max(0, state.pendingRequests - 1) }));
    }
  },

  deletePlaylist: async (id) => {
    try {
      const response = await axiosClient.delete(`/library/playlists/${id}`);
      if (response.data && response.data.success) {
        set({ playlists: get().playlists.filter((p) => p.id !== id) });
        if (get().currentPlaylist?.id === id) {
          set({ currentPlaylist: null });
        }
      }
    } catch (e) {
      console.error(e);
      reportServerFailure(e);
    }
  },

  addTrackToPlaylist: async (playlistId, track, index) => {
    try {
      const response = await axiosClient.post(`/library/playlists/${playlistId}/tracks`, trackPayload(track), { params: { index } });
      if (response.data && response.data.success) {
        get().updatePlaylist(response.data.data);
        return true;
      }
    } catch (e) {
      console.error(e);
      reportServerFailure(e);
    }
    return false;
  },

  removeTrackFromPlaylist: async (playlistId, trackId) => {
    try {
      const response = await axiosClient.delete(`/library/playlists/${playlistId}/tracks/${trackId}`);
      if (response.data && response.data.success) {
        const previous = get().currentPlaylist?.id === playlistId ? get().currentPlaylist : get().playlists.find(p => p.id === playlistId);
        const index = previous?.tracks.findIndex(t => t.audiusTrackId === trackId) ?? -1;
        const removed = previous?.tracks[index];
        const removeTrack = (playlist: Playlist) => {
          if (playlist.id !== playlistId) return playlist;
          const tracks = playlist.tracks
            .filter(track => track.audiusTrackId !== trackId)
            .map((track, index) => ({ ...track, position: index + 1 }));
          return { ...playlist, tracks };
        };
        set(state => ({
          playlists: state.playlists.map(removeTrack),
          currentPlaylist: state.currentPlaylist && removeTrack(state.currentPlaylist),
        }));
        if (removed) set({ undoRemoval: { playlistId, run: () => {
          set({ undoRemoval: null });
          const playlist = get().currentPlaylist;
          if (playlist?.id === playlistId && !playlist.tracks.some(t => t.audiusTrackId === trackId)) {
            void get().addTrackToPlaylist(playlistId, mapDbTrackToTrack(removed), Math.min(index, playlist.tracks.length));
          }
        } } });
      }
    } catch (e) {
      console.error(e);
      reportServerFailure(e);
    }
  },

  fetchHistory: async () => {
    try {
      const response = await axiosClient.get('/library/history');
      if (response.data && response.data.success) {
        const mapped = (response.data.data || []).map(mapDbTrackToTrack);
        set({ history: mapped });
      }
    } catch (e) {
      console.error(e);
    }
  },

  logHistory: async (track) => {
    try {
      const response = await axiosClient.post('/library/history', trackPayload(track));
      if (response.data && response.data.success) {
        // Optimistically insert to top of history, keeping max 10
        const currentHistory = get().history.filter((t) => t.id !== track.id);
        set({ history: [track, ...currentHistory].slice(0, 10) });
      }
    } catch (e) {
      console.error(e);
    }
  },
}));

useLibraryStore.subscribe(({ undoRemoval }, previous) => {
  if (!undoRemoval || undoRemoval === previous.undoRemoval) return;
  setTimeout(() => {
    if (useLibraryStore.getState().undoRemoval === undoRemoval) {
      useLibraryStore.setState({ undoRemoval: null });
    }
  }, 6500);
});

export function toggleLike(track: Track) {
  const library = useLibraryStore.getState();
  if (!useAuthStore.getState().isAuthenticated) {
    return;
  }
  if (library.favorites.some(item => item.id === track.id)) void library.unlikeTrack(track.id);
  else void library.likeTrack(track);
}
