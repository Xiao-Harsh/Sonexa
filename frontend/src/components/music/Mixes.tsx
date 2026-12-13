import { useEffect, useMemo, useRef, useState } from 'react';
import { Play, Music } from 'lucide-react';
import { musicApi, type Track } from '../../api/musicApi';
import { useLibraryStore } from '../../store/libraryStore';
import { usePlayerStore } from '../../store/playerStore';

interface Mix { title: string; tracks: Track[] }
const defaults = [
  { title: 'Global Hits', query: 'Pop' },
  { title: 'Bollywood Hits', query: 'Bollywood Hindi' },
  { title: 'Hip-Hop & Rap', query: 'Hip Hop' },
  { title: 'Chill Lo-Fi & Indie', query: 'Lo-fi' },
];

export function Mixes({ compact = false }: { compact?: boolean }) {
  const history = useLibraryStore(state => state.history);
  const favorites = useLibraryStore(state => state.favorites);
  const artists = [...new Set([...history.slice(0, 1), ...favorites, ...history]
    .map(track => track.user?.name).filter(name => name && name !== 'Unknown Artist'))];
  const [first, second] = artists;
  const seeds = useMemo(() => [
    ...[first, second].filter(Boolean).map(name => ({ title: name + ' Mix', query: name })),
    ...defaults,
  ].slice(0, compact ? 3 : 4), [first, second, compact]);
  const [mixes, setMixes] = useState<Mix[]>([]);
  const [loading, setLoading] = useState(true);
  const cache = useRef(new Map<string, Track[]>());
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      const results = await Promise.all(seeds.map(seed =>
        cache.current.get(seed.query) ??
        musicApi.searchTracks(seed.query, 15, 0, controller.signal).catch(() => [] as Track[])));
      if (controller.signal.aborted) return;
      cache.current.clear();
      results.forEach((tracks, index) => {
        if (tracks.length) cache.current.set(seeds[index].query, tracks);
      });
      const used = new Set<string>();
      const groups = results.map((tracks, index) => ({
        title: seeds[index].title,
        tracks: tracks.filter(track => {
          if (used.has(track.id)) return false;
          used.add(track.id);
          return true;
        }),
      }));
      setMixes(groups.filter(group => group.tracks.length));
      setLoading(false);
    }, 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [seeds]);
  if (!mixes.length && !loading) return null;
  const gridClass = compact ? 'grid grid-cols-1 min-[540px]:grid-cols-2 md:grid-cols-3 gap-4' : 'grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4';
  if (loading && !mixes.length) {
    return <section aria-hidden="true" className="space-y-4">
      <h2 className="text-base sm:text-lg font-bold tracking-tight">{compact ? 'Made for you' : 'Your Mixes'}</h2>
      <div className={gridClass}>
        {seeds.map(seed => <div key={seed.title} className={'rounded-2xl bg-white/5 animate-pulse ' + (compact ? 'h-40' : 'aspect-[4/5]')} />)}
      </div>
    </section>;
  }
  return <section className="space-y-4">
    <h2 className="text-base sm:text-lg font-bold tracking-tight">{compact ? 'Made for you' : 'Your Mixes'}</h2>
    <div className={gridClass}>
      {mixes.map(mix => {
        const names = [...new Set(mix.tracks.map(track => track.user?.name).filter(Boolean))];
        const art = mix.tracks.find(track => track.artwork)?.artwork;
        const src = art?.['480x480'] || art?.['150x150'];
        return <button key={mix.title} onClick={() => usePlayerStore.getState().playList(mix.tracks)}
          className={'group relative bg-[#141414] rounded-2xl border border-white/10 overflow-hidden flex flex-col justify-end p-4 text-left ' + (compact ? 'h-40' : 'aspect-[4/5]')}>
          <Music className="absolute inset-0 m-auto text-neutral-500" />
          {src && <img key={src} src={src} alt="" width={480} height={480} loading="lazy" decoding="async" onError={e => { e.currentTarget.hidden = true; }}
            className="absolute inset-0 size-full object-cover group-hover:scale-105 transition-transform duration-700" />}
          <span className="absolute inset-0 bg-gradient-to-t from-black via-black/30 to-transparent" />
          <span className="relative text-sm font-bold truncate w-full">{mix.title}</span>
          <span className="relative line-clamp-2 text-xs text-neutral-300">{names.slice(0, 3).join(', ')}</span>
          <span className="absolute right-3 top-3 bg-white text-black p-2 rounded-full opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100"><Play size={15} fill="currentColor" /></span>
        </button>;
      })}
    </div>
  </section>;
}
