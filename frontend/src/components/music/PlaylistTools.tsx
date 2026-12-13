import { useState } from 'react';
import { ListMusic, Pencil } from 'lucide-react';
import { type Playlist, useLibraryStore } from '../../store/libraryStore';
import { Sheet } from './TrackActions';

export function PlaylistCover({ playlist }: { playlist: Playlist }) {
  const covers = [...new Set(playlist.tracks.map(t => t.coverArtUrl).filter(Boolean))].slice(0, 4);
  const tiles = covers.length === 4 ? covers : covers.slice(0, 1);
  return <span className={'grid relative size-full rounded-[inherit] bg-neutral-900 overflow-hidden ' + (tiles.length === 4 ? 'grid-cols-2 grid-rows-2' : '')}>
    <ListMusic className="absolute inset-0 m-auto text-neutral-500 size-1/3" />
    {tiles.map(src => <img key={src} src={src} loading="lazy" className="relative size-full object-cover" alt=""
      onError={e => { e.currentTarget.style.visibility = 'hidden'; }} />)}
  </span>;
}

export function PlaylistEditor({ playlist, close }: { playlist?: Playlist; close: () => void }) {
  const [name, setName] = useState(playlist?.name || '');
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  return <Sheet title={playlist ? 'Rename playlist' : 'New playlist'} close={close}>
    <form className="space-y-4" onSubmit={async e => {
      e.preventDefault();
      if (saving || !name.trim()) return;
      setSaving(true);
      const state = useLibraryStore.getState();
      const saved = playlist ? await state.renamePlaylist(playlist.id, name.trim()) : await state.createPlaylist(name.trim());
      setSaving(false);
      if (saved) close();
      else setFailed(true);
    }}>
      <input autoFocus aria-label="Playlist name" className="field w-full" value={name} required maxLength={100}
        placeholder="Playlist name" onChange={e => setName(e.target.value)} />
      {failed && <p role="alert">Could not save playlist. Try again.</p>}
      <div className="flex gap-4 justify-end">
        <button type="button" onClick={close}>Cancel</button>
        <button className="pill" disabled={saving || !name.trim()}>{playlist ? 'Save' : 'Create'}</button>
      </div>
    </form>
  </Sheet>;
}

export function Rename({ playlist }: { playlist: Playlist }) {
  const [editing, setEditing] = useState(false);
  return <>
    <button className="icon-btn" title="Rename playlist" onClick={() => setEditing(true)}><Pencil size={15} /></button>
    {editing && <PlaylistEditor playlist={playlist} close={() => setEditing(false)} />}
  </>;
}
