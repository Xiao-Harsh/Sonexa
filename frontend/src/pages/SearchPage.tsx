import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useSiteNavigate } from '../hooks/useSiteNavigate';
import { Music, X } from 'lucide-react';
import { musicApi, type Track } from '../api/musicApi';
import { SearchBar } from '../components/music/SearchBar';
import { TrackCard } from '../components/music/TrackCard';
import { TrackRow } from '../components/music/TrackRow';
import { PlayActions, Skeletons } from '../components/music/TrackActions';
import { Mixes } from '../components/music/Mixes';
import { EmptyState } from '../components/ui/EmptyState';
import { usePlayerStore } from '../store/playerStore';
import { getSearchHistory, saveSearchQuery, clearSearchHistory, removeSearchQuery } from '../utils/searchHistory';

export function SearchPage() {
  const [params] = useSearchParams();
  const navigate = useSiteNavigate();
  const query = params.get('q')?.trim() || '';
  const search = useCallback((q: string, typing = false) => {
    if (q !== query) navigate(q ? '/search?q=' + encodeURIComponent(q) : '/search', { replace: typing });
  }, [query, navigate]);
  const editQuery = useCallback((q: string) => search(q, true), [search]);
  return <div className="space-y-8 text-left">
    <h1 className="text-3xl font-bold tracking-tight">Explore</h1>
    <SearchBar onSearch={editQuery} initialValue={query} />
    {!query && <Recents search={search} />}
    <Results key={query} query={query} />
    {!query && <Mixes compact />}
  </div>;
}

function Recents({ search }: { search: (q: string) => void }) {
  const [entries, setEntries] = useState(getSearchHistory);
  if (!entries.length) return null;
  return <div className="flex gap-2 items-center flex-wrap text-xs text-neutral-400">
    <span className="eyebrow">Recent</span>
    {entries.map(item => <div key={item} className="flex max-w-full items-center rounded-full bg-neutral-900 border border-white/10">
      <button className="truncate pl-3 hover:text-white" onClick={() => search(item)}>{item}</button>
      <button className="icon-btn" aria-label={'Remove ' + item} onClick={() => setEntries(removeSearchQuery(item))}><X size={13} /></button>
    </div>)}
    <button onClick={() => { clearSearchHistory(); setEntries([]); }}>Clear</button>
  </div>;
}

function Results({ query }: { query: string }) {
  const [tracks, setTracks] = useState<Track[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [more, setMore] = useState(true);
  const offset = useRef(0);
  const seen = useRef(new Set<string>());
  const pending = useRef<AbortController | null>(null);
  const load = useCallback(async () => {
    if (pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setLoading(true);
    setFailed(false);
    try {
      const data = query
        ? await musicApi.searchTracks(query, 20, offset.current, controller.signal)
        : await musicApi.getTrendingTracks('', 20, offset.current);
      if (controller.signal.aborted) return;
      offset.current += data.length;
      const additions = data.filter(track => {
        if (seen.current.has(track.id)) return false;
        seen.current.add(track.id);
        return true;
      });
      setMore(data.length === 20 && additions.length > 0);
      if (additions.length) setTracks(previous => previous.concat(additions));
    } catch {
      if (!controller.signal.aborted) setFailed(true);
    } finally {
      if (!controller.signal.aborted) {
        pending.current = null;
        setLoading(false);
      }
    }
  }, [query]);
  useEffect(() => {
    const timer = setTimeout(() => {
      if (query) saveSearchQuery(query);
      void load();
    }, 0);
    return () => { clearTimeout(timer); pending.current?.abort(); };
  }, [query, load]);
  if (loading && !tracks.length) return <Skeletons />;
  if (!failed && !tracks.length) return <EmptyState icon={Music} title="No results found"
    description={query ? 'Try a different song or artist.' : 'Trending songs are unavailable right now.'} />;
  return <section className="space-y-4">
    <div className="flex items-center justify-between flex-wrap gap-3">
      <h2 className="text-lg font-bold break-words max-w-full">{query ? 'Results for “' + query + '”' : 'Trending Now'}</h2>
      <PlayActions tracks={tracks} />
    </div>
    {query ? <div>{tracks.map(track => <TrackRow key={track.id} track={track} tracks={tracks} />)}</div> :
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5 gap-4">
        {tracks.map(track => <TrackCard key={track.id} track={track} onPlay={() => {
          const state = usePlayerStore.getState();
          state.playTrack(track, tracks);
        }} />)}
      </div>}
    <div className="text-center">
      {failed && <p role="alert" className="text-sm text-neutral-400 mb-2">Could not load songs. Check your connection.</p>}
      {(more || failed) && <button className="pill" disabled={loading} onClick={load}>{loading ? 'Loading…' : failed ? 'Retry' : 'Load more'}</button>}
    </div>
  </section>;
}
