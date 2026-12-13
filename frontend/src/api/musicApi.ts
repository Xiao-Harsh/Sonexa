import axiosClient from './axiosClient';

export interface Track {
  id: string;
  title: string;
  description?: string;
  duration: number;
  genre: string;
  mood?: string;
  user: {
    name: string;
    username: string;
    artwork?: {
      "150x150"?: string;
      "480x480"?: string;
      "1000x1000"?: string;
    };
  };
  artwork?: {
    "150x150"?: string;
    "480x480"?: string;
    "1000x1000"?: string;
  };
  stream?: {
    url?: string;
    mirrors?: string[];
  };
}

const pending = new Map<string, Promise<Track[]>>();

async function loadTracks(path: string, params: Record<string, string | number | undefined>, signal?: AbortSignal) {
  const { data } = await axiosClient.get(path, { params, signal });
  if (!data?.success || !Array.isArray(data.data?.data)) throw new Error('Invalid music response');
  return data.data.data as Track[];
}

export const musicApi = {
  async getTrack(id: string, signal: AbortSignal): Promise<Track> {
    if (!/^[a-zA-Z0-9_-]{1,100}$/.test(id)) throw new Error('Invalid song link');
    const { data } = await axiosClient.get('/music/track/' + id, { signal });
    const track = data?.data?.data;
    if (!track?.id || !track.title || !track.user) throw new Error('Song unavailable');
    return track;
  },

  searchTracks: (query: string, limit = 20, offset = 0, signal?: AbortSignal) =>
    loadTracks('/music/search', { q: query.trim(), limit, offset }, signal),

  getTrendingTracks: (genre = '', limit = 20, offset = 0): Promise<Track[]> => {
    const params = { genre, limit, offset };
    const key = JSON.stringify(params);
    const existing = pending.get(key);
    if (existing) return existing;
    const request = loadTracks('/music/trending', params).finally(() => pending.delete(key));
    pending.set(key, request);
    return request;
  },
};
