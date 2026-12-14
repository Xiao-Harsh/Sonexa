import { useFavoriteAction } from '../../hooks/useFavoriteAction';
import type { ReactNode } from 'react';
import { Heart, Pause, Play } from 'lucide-react';
import type { Track } from '../../api/musicApi';
import { usePlayerStore } from '../../store/playerStore';
import { useLibraryStore, isFavorite } from '../../store/libraryStore';
import { Artist, Artwork, PlayingMark, TrackMenu } from './TrackActions';
import { formatDuration } from '../../utils/formatDuration';

export function TrackRow({ track, tracks, children }: { track: Track; tracks: Track[]; children?: ReactNode }) {
  const active = usePlayerStore(state => state.queue[state.currentTrackIndex]?.id === track.id);
  const playing = usePlayerStore(state => state.isPlaying && state.queue[state.currentTrackIndex]?.id === track.id);
  const toggleLike = useFavoriteAction();
  const liked = useLibraryStore(state => isFavorite(state.favorites, track.id));
  function play() {
    const state = usePlayerStore.getState();
    if (active) state.togglePlay();
    else {
      state.playTrack(track, tracks);
    }
  }
  return <div className={'group flex items-center gap-1 sm:gap-3 py-2 px-1 border-b border-white/5 hover:bg-white/5 rounded-lg ' + (active ? 'bg-white/5' : '')}>
    <button title={playing ? 'Pause' : 'Play'} className="icon-btn" onClick={play}>
      {playing ? <><span className="group-hover:hidden"><PlayingMark track={track} /></span><Pause className="hidden group-hover:block" size={16} /></> : <Play size={15} fill="currentColor" />}
    </button>
    <button className="size-9 rounded-lg shrink-0 hidden min-[360px]:block" onClick={play} aria-label={'Play ' + track.title}><Artwork track={track} /></button>
    <div className="min-w-0 flex-1 text-left text-xs sm:text-sm">
      <button className="block truncate max-w-full font-semibold" onClick={play} title={track.title}>{track.title}</button>
      <div className="text-neutral-400 text-xs"><Artist track={track} /></div>
    </div>
    <span className="hidden lg:block text-xs text-neutral-400 w-1/6 truncate">{track.genre}</span>
    <span className="text-xs text-neutral-400 tabular-nums">{formatDuration(track.duration)}</span>
    <button className="icon-btn" onClick={() => toggleLike(track)} aria-pressed={liked} title={liked ? 'Unlike' : 'Like'}>
      <Heart size={15} className={liked ? 'fill-rose-500 text-rose-500' : ''} />
    </button>
    <TrackMenu track={track}>{children}</TrackMenu>
  </div>;
}
