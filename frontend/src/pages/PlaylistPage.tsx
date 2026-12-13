import { useSiteNavigate, useSiteBack } from '../hooks/useSiteNavigate';
import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useLibraryStore, mapDbTrackToTrack } from '../store/libraryStore';
import { TrackRow } from '../components/music/TrackRow';
import { PlayActions } from '../components/music/TrackActions';
import { PlaylistCover, Rename } from '../components/music/PlaylistTools';
import { formatDuration } from '../utils/formatDuration';
import { Loader2, ArrowUp, ArrowDown, Trash2, ArrowLeft, Music } from 'lucide-react';
import { motion } from 'framer-motion';
import { EmptyState } from '../components/ui/EmptyState';

export const PlaylistPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useSiteNavigate();
  const { undoRemoval, currentPlaylist: loadedPlaylist, pendingRequests, fetchPlaylistDetails, removeTrackFromPlaylist, reorderPlaylist } = useLibraryStore();
  const [filter, setFilter] = useState('');
  const [saving, setSaving] = useState(false);

  const currentPlaylist = loadedPlaylist?.id === Number(id) ? loadedPlaylist : null;
  const [requestedId, setRequestedId] = useState<string>();


  useEffect(() => {
    const controller = new AbortController();
    if (id) void fetchPlaylistDetails(Number(id), controller.signal).then(() => {
      if (!controller.signal.aborted) setRequestedId(id);
    });
    return () => controller.abort();
  }, [id, fetchPlaylistDetails]);

  const handleBack = useSiteBack('/library?tab=playlists');

  if ((requestedId !== id || pendingRequests > 0) && !currentPlaylist) {
    return (
      <div className="flex flex-col items-center justify-center py-32 text-neutral-500 gap-3">
        <Loader2 className="w-8 h-8 text-white animate-spin" />
        <span className="text-sm font-medium tracking-wide">Loading playlist...</span>
      </div>
    );
  }

  if (!currentPlaylist) {
    return (
      <div className="text-center py-24 space-y-4">
        <h2 className="text-xl font-semibold text-neutral-400">Playlist not found</h2>
        <button
          onClick={handleBack}
          className="flex items-center gap-2 px-4 py-2 bg-neutral-900 hover:bg-neutral-800 border border-white/10 rounded-xl text-xs font-semibold hover:border-white/20 transition-all cursor-pointer text-white active:scale-95 mx-auto"
        >
          <ArrowLeft className="w-4 h-4" />
          Go Back
        </button>
      </div>
    );
  }

  const tracks = (currentPlaylist.tracks || []).map(mapDbTrackToTrack);

  const visible = tracks.filter(track => (track.title + ' ' + track.user.name).toLowerCase().includes(filter.trim().toLowerCase()));
  const total = tracks.reduce((sum, track) => sum + track.duration, 0);
  const date = new Date(currentPlaylist.createdAt);
  const playlistId = currentPlaylist.id;
  const indices = new Map(tracks.map((track, index) => [track.id, index]));
  async function move(index: number, direction: number) {
    if (saving) return;
    const ids = tracks.map(track => track.id);
    ids.splice(index + direction, 0, ...ids.splice(index, 1));
    setSaving(true);
    await reorderPlaylist(playlistId, ids);
    setSaving(false);
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -15 }}
      transition={{ duration: 0.4, ease: 'easeOut' }}
      className="space-y-8 text-left"
    >
      <div className="flex flex-col sm:flex-row items-center sm:items-end gap-4 sm:gap-6 pb-6 border-b border-white/5 text-center sm:text-left">
        <button
          onClick={handleBack}
          className="self-start sm:self-auto p-2.5 sm:p-3 bg-[#141414] hover:bg-neutral-800 border border-white/5 hover:border-white/10 rounded-xl text-neutral-400 hover:text-white transition-all cursor-pointer shrink-0 active:scale-95 shadow-sm"
          title="Go Back"
          aria-label="Go Back"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>

        <div className="w-24 h-24 sm:w-32 sm:h-32 bg-[#141414] border border-white/10 rounded-xl sm:rounded-2xl flex items-center justify-center shadow-lg shrink-0">
          <PlaylistCover playlist={currentPlaylist} />
        </div>

        <div className="space-y-1.5 sm:space-y-2 flex-1 min-w-0 max-w-full">
          {/* Directory Breadcrumb */}
          <div className="flex items-center justify-center sm:justify-start gap-1.5 text-[11px] font-semibold text-neutral-400">
            <button
              onClick={() => navigate('/library?tab=playlists')}
              className="hover:text-white transition-colors cursor-pointer"
            >
              Library
            </button>
            <span className="text-neutral-400">/</span>
            <span className="text-neutral-300">Playlists</span>
            <span className="text-neutral-400">/</span>
            <span className="text-white truncate max-w-[160px] sm:max-w-[240px]">{currentPlaylist.name}</span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white mt-1 truncate">
            {currentPlaylist.name}
          </h1>
          <p className="text-neutral-400 text-xs font-medium">
            {tracks.length} tracks · {formatDuration(total)} {Number.isFinite(date.getTime()) && '· ' + date.toLocaleDateString()}
            <Rename playlist={currentPlaylist} />
          </p>
        </div>

        {undoRemoval && undoRemoval.playlistId === playlistId &&
          <button className="pill" onClick={undoRemoval.run}>Undo removal</button>}
        <PlayActions tracks={visible} />
      </div>
      {tracks.length > 0 ? (
        <div>
          <input className="field mb-3 w-full max-w-sm" aria-label="Search playlist" placeholder="Find a song or artist"
            value={filter} onChange={e => setFilter(e.target.value)} />
          {!visible.length && <p className="text-sm text-neutral-400">No matching songs.</p>}
          {visible.map(track => {
            const index = indices.get(track.id)!;
            return <TrackRow key={track.id} track={track} tracks={visible}>
              <button className="menu-row" disabled={saving || index === 0} onClick={() => move(index, -1)}><ArrowUp />Move up</button>
              <button className="menu-row" disabled={saving || index === tracks.length - 1} onClick={() => move(index, 1)}><ArrowDown />Move down</button>
              <button className="menu-row text-rose-400" disabled={saving}
                onClick={() => removeTrackFromPlaylist(playlistId, track.id)}><Trash2 />Remove from playlist</button>
            </TrackRow>;
          })}
        </div>
      ) : (
        <EmptyState
          icon={Music}
          title="Empty Playlist"
          description="There are no tracks in this playlist yet. Start exploring and add tracks!"
          actionLabel="Find Tracks"
          onAction={() => navigate('/search')}
        />
      )}
    </motion.div>
  );
};
