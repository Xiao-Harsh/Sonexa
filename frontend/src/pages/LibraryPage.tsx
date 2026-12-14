import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ChevronDown, Heart, ListMusic, Plus, Trash2 } from 'lucide-react';
import { motion } from 'framer-motion';
import { useLibraryStore, type Playlist } from '../store/libraryStore';
import { usePlayerStore } from '../store/playerStore';
import { TrackCard } from '../components/music/TrackCard';
import { PlayActions, Sheet, Skeletons } from '../components/music/TrackActions';
import { PlaylistCover, PlaylistEditor, Rename } from '../components/music/PlaylistTools';
import { EmptyState } from '../components/ui/EmptyState';

export function LibraryPage() {
  const { undoRemoval, favorites, playlists, pendingRequests, deletePlaylist } = useLibraryStore();
  const [params, setParams] = useSearchParams();
  const likes = params.get('tab') !== 'playlists';
  const [deleting, setDeleting] = useState<Playlist | null>(null);
  const [filter, setFilter] = useState('');
  const [sort, setSort] = useState('recent');
  const term = filter.trim().toLowerCase();
  const songs = favorites.filter(t => (t.title + ' ' + t.user?.name).toLowerCase().includes(term));
  const lists = playlists.filter(p => p.name.toLowerCase().includes(term));
  if (sort === 'title') {
    songs.sort((a, b) => a.title.localeCompare(b.title));
    lists.sort((a, b) => a.name.localeCompare(b.name));
  } else if (sort === 'artist') songs.sort((a, b) => a.user.name.localeCompare(b.user.name));
  function changeTab(tab: string) {
    if ((tab === 'likes') === likes) return;
    setParams(tab === 'likes' ? {} : { tab });
    setSort('recent');
    setFilter('');
  }
  return <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} className="space-y-6 text-left">
    <h1 className="text-3xl font-bold tracking-tight">Your Library</h1>
    <div className="flex items-center flex-wrap gap-2 border-b border-white/5 pb-4">
      {['likes', 'playlists'].map(tab => <button key={tab} onClick={() => changeTab(tab)}
        className={'pill ' + (likes === (tab === 'likes') ? '' : '!bg-neutral-900 !text-neutral-400 border border-white/10')}>
        {tab === 'likes' ? 'Liked Songs' : 'Playlists'}
      </button>)}
      {likes && undoRemoval && undoRemoval.playlistId === undefined &&
        <button className="pill" onClick={undoRemoval.run}>Undo unlike</button>}
      {!likes && <button className="pill sm:ml-auto" onClick={() => setParams({ tab: 'playlists', new: '1' }, { replace: true })}><Plus size={14} />Create Playlist</button>}
    </div>
    <div className="flex gap-2 flex-wrap">
      <input className="field min-w-0 flex-1 basis-44" aria-label="Filter library" placeholder={likes ? 'Find a song or artist' : 'Find a playlist'}
        value={filter} onChange={e => setFilter(e.target.value)} />
      <div className="relative">
        <select className="field h-full appearance-none pl-4 pr-10 cursor-pointer" aria-label="Sort library" value={sort} onChange={e => setSort(e.target.value)}>
          <option value="recent">Recently added</option><option value="title">Title</option>
          {likes && <option value="artist">Artist</option>}
        </select>
        <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2" />
      </div>
      {likes && <PlayActions tracks={songs} />}
    </div>
    {pendingRequests > 0 ? <Skeletons /> : term && !(likes ? songs : lists).length ?
      <p className="text-sm text-neutral-400">No matches in your library.</p> :
      likes ? (songs.length ? <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5 gap-4">
        {songs.map(track => <TrackCard key={track.id} track={track} onPlay={() => {
          const state = usePlayerStore.getState();
          state.playTrack(track, songs);
        }} />)}
      </div> : <EmptyState icon={Heart} title="No Liked Songs" description="Songs you favorite will appear here." />) :
      lists.length ? <div className="grid grid-cols-1 min-[480px]:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4">
        {lists.map(playlist => <div key={playlist.id} className="relative bg-[#141414] border border-white/5 rounded-2xl p-4 hover:border-white/15 transition-colors">
          <Link to={'/playlist/' + playlist.id} className="block space-y-3">
            <div className="aspect-square rounded-xl"><PlaylistCover playlist={playlist} /></div>
            <h2 className="font-bold text-sm truncate">{playlist.name}</h2>
            <p className="text-xs text-neutral-400">{playlist.tracks.length} tracks</p>
          </Link>
          <div className="absolute top-5 right-5 flex bg-neutral-900/90 rounded-full">
            <Rename playlist={playlist} />
            <button title="Delete playlist" className="icon-btn hover:text-rose-400" onClick={() => setDeleting(playlist)}><Trash2 size={15} /></button>
          </div>
        </div>)}
      </div> : <EmptyState icon={ListMusic} title="No Playlists" description="Create a playlist to collect songs." />}
    {params.has('new') && <PlaylistEditor close={() => {
      setFilter('');
      setParams({ tab: 'playlists' }, { replace: true });
    }} />}
    {deleting && <Sheet title="Delete playlist?" close={() => setDeleting(null)}>
      <p className="break-words">Permanently delete “{deleting.name}”?</p>
      <div className="flex gap-4 justify-end mt-4">
        <button autoFocus onClick={() => setDeleting(null)}>Cancel</button>
        <button className="pill !bg-rose-500 !text-white" onClick={() => {
          void deletePlaylist(deleting.id);
          setDeleting(null);
        }}>Delete</button>
      </div>
    </Sheet>}
  </motion.div>;
}
