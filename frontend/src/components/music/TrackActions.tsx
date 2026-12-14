import { useSiteNavigate, skipCurrentLink } from '../../hooks/useSiteNavigate';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { Check, Ellipsis, Heart, Link2, ListEnd, ListPlus, ListStart, Music, Play, Shuffle, UserRound, X } from 'lucide-react';
import type { Track } from '../../api/musicApi';
import { usePlayerStore } from '../../store/playerStore';
import { useLibraryStore, toggleLike, isFavorite } from '../../store/libraryStore';
import { useAuthStore } from '../../store/authStore';

export function Sheet({ title, close, children, drawer = false }: { title: string; close: () => void; children: ReactNode; drawer?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return createPortal(
    <dialog ref={ref} data-drawer={drawer || undefined} aria-label={title} onCancel={close} onClick={e => {
      e.stopPropagation();
      if (e.target === e.currentTarget) close();
    }} className="m-auto rounded-2xl w-[min(22rem,92vw)] max-h-[85dvh] backdrop:bg-black/60 backdrop:backdrop-blur-sm bg-[#141414] text-white border border-white/10 shadow-2xl">
      <div className="p-4 text-left text-sm">
        <div className="flex justify-between items-center mb-3 gap-2 border-b border-white/10 pb-2">
          <h2 className="truncate font-bold">{title}</h2>
          <button aria-label="Close" className="icon-btn" onClick={close}><X size={18} /></button>
        </div>
        {children}
      </div>
    </dialog>, document.body);
}

function artistPath(track: Track) {
  return '/search?q=' + encodeURIComponent(track.user?.name || track.user?.username || '');
}

export function Artist({ track }: { track: Track }) {
  if (!track.user?.name) return <>Unknown artist</>;
  return <Link to={artistPath(track)} className="block truncate hover:text-white hover:underline"
    onClick={e => {
      e.stopPropagation();
      skipCurrentLink(e);
      usePlayerStore.setState({ expanded: false, panel: null });
    }}>{track.user.name}</Link>;
}

function PlaylistPicker({ track, close }: { track: Track; close: () => void }) {
  const { playlists, createPlaylist, addTrackToPlaylist } = useLibraryStore();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [name, setName] = useState('');
  async function save(id?: number) {
    if (busy) return;
    setBusy(true);
    const target = id ?? (await createPlaylist(name.trim()))?.id;
    if (!id && target) setName('');
    if (target && await addTrackToPlaylist(target, track)) {
      close();
    } else {
      setError(target ? 'Could not add this track. Choose a playlist to retry.' : 'Could not create playlist.');
    }
    setBusy(false);
  }
  return <>
    <form className="flex gap-2 mb-2" onSubmit={e => { e.preventDefault(); if (name.trim()) void save(); }}>
      <input aria-label="New playlist name" placeholder="New playlist name" className="field flex-1 min-w-0"
        maxLength={100} value={name} onChange={e => setName(e.target.value)} />
      <button className="pill" disabled={busy || !name.trim()}>Create & add</button>
    </form>
    {error && <p role="alert" className="text-xs text-rose-300">{error}</p>}
    {playlists.map(p => {
      const saved = p.tracks.some(t => t.audiusTrackId === track.id);
      return <button key={p.id} disabled={busy || saved} className="menu-row" onClick={() => save(p.id)}>
        {saved ? <Check /> : <ListPlus />}<span className="truncate">{p.name}</span>
      </button>;
    })}
  </>;
}

export function TrackMenu({ track, children }: { track: Track; children?: ReactNode }) {
  const [view, setView] = useState<'actions' | 'save' | 'copy' | null>(null);
  const navigate = useSiteNavigate();
  const liked = useLibraryStore(state => isFavorite(state.favorites, track.id));
  const active = usePlayerStore(s => s.queue[s.currentTrackIndex]?.id === track.id);
  const close = () => setView(null);
  const link = '/track/' + encodeURIComponent(track.id);
  function queue(next: boolean) {
    usePlayerStore.getState().enqueue(track, next);
    close();
  }
  function requireLogin() {
    if (useAuthStore.getState().isAuthenticated) return false;
    close();
    usePlayerStore.setState({ expanded: false, panel: null });
    navigate('/login');
    return true;
  }
  return <>
    <button title="More options" aria-label={'Options for ' + track.title} className="icon-btn" aria-haspopup="dialog"
      onClick={e => { e.stopPropagation(); setView('actions'); }}><Ellipsis size={18} /></button>
    {view && <Sheet title={view === 'save' ? 'Add to Playlist' : track.title} close={close}>
      {view === 'save' ? <PlaylistPicker track={track} close={close} /> : view === 'copy' ?
        <input aria-label="Song link" readOnly value={location.origin + link} onFocus={e => e.target.select()} className="field w-full" /> :
        <>
          <button className="menu-row" onClick={() => { if (!requireLogin()) toggleLike(track); close(); }}>
            <Heart className={liked ? 'fill-rose-500 text-rose-500' : ''} />{liked ? 'Remove from Liked Songs' : 'Add to Liked Songs'}
          </button>
          <button className="menu-row" disabled={active} onClick={() => queue(true)}><ListStart />Play Next</button>
          <button className="menu-row" disabled={active} onClick={() => queue(false)}><ListEnd />Add to Queue</button>
          <button className="menu-row" onClick={() => { if (!requireLogin()) setView('save'); }}><ListPlus />Add to Playlist</button>
          <button className="menu-row" onClick={async () => {
            try {
              await navigator.clipboard.writeText(location.origin + link);
              close();
            } catch { setView('copy'); }
          }}><Link2 />Copy song link</button>
          <button className="menu-row" onClick={() => {
            close();
            usePlayerStore.setState({ expanded: false, panel: null });
            navigate(artistPath(track));
          }}><UserRound />View artist</button>
          {children && <div onClick={close}>{children}</div>}
        </>}
    </Sheet>}
  </>;
}

export function PlayingMark({ track }: { track: Track }) {
  const active = usePlayerStore(s => s.isPlaying && s.queue[s.currentTrackIndex]?.id === track.id);
  return active ? <span aria-label="Playing" role="img" className="equalizer"><i /><i /><i /></span> : null;
}

export function Artwork({ track }: { track: Track }) {
  const src = track.artwork?.['480x480'] || track.artwork?.['150x150'] || track.user?.artwork?.['150x150'];
  return <span className="relative grid place-items-center size-full bg-neutral-900 overflow-hidden rounded-[inherit]">
    <Music size={18} className="text-neutral-500" />
    {src && <img key={src} alt="" src={src} loading="lazy" decoding="async" className="absolute inset-0 size-full object-cover"
      onError={e => { e.currentTarget.style.display = 'none'; }} />}
  </span>;
}

export function PlayActions({ tracks }: { tracks: Track[] }) {
  const play = usePlayerStore.getState().playList;
  if (!tracks.length) return null;
  return <div className="flex gap-2">
    <button className="pill" onClick={() => play(tracks)}><Play size={13} fill="currentColor" />Play all</button>
    <button className="pill" onClick={() => play(tracks, true)}><Shuffle size={14} />Shuffle</button>
  </div>;
}

export function Skeletons() {
  return <div role="status" aria-label="Loading music" className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-4 2xl:grid-cols-5 gap-3 sm:gap-4 md:gap-5">
    {[0, 1, 2, 3].map(i => <div key={i} className="rounded-xl bg-white/5 animate-pulse p-2.5 sm:p-3.5 md:p-4">
      <div className="aspect-square bg-white/5 rounded-lg" /><div className="mt-3 h-3 bg-white/10 w-2/3 rounded-full" />
    </div>)}
  </div>;
}
