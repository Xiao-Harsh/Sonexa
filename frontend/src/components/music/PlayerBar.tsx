import { useFavoriteAction } from '../../hooks/useFavoriteAction';
import { musicApi, type Track } from '../../api/musicApi';
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowDown, ArrowUp, ChevronDown, ChevronUp, AudioLines, Music, GripVertical, Heart, ListMusic, Loader2, Pause, Play, Repeat, Repeat1, RotateCcw, Shuffle, SkipBack, SkipForward, Timer, X } from 'lucide-react';
import { usePlayerStore } from '../../store/playerStore';
import { useLibraryStore, isFavorite } from '../../store/libraryStore';
import { formatDuration } from '../../utils/formatDuration';
import { Artist, Artwork, PlayingMark, Sheet, TrackMenu } from './TrackActions';

const player = usePlayerStore.getState;
const closePanel = () => usePlayerStore.setState({ panel: null });
const collapse = () => usePlayerStore.setState({ expanded: false });

function progress(time: number, duration: number) {
  return duration > 0 ? Math.max(0, Math.min(time / duration, 1)) : 0;
}

function Timeline({ large = false, compact = false }: { large?: boolean; compact?: boolean }) {
  const current = usePlayerStore(s => s.currentTime);
  const duration = usePlayerStore(s => s.duration);
  const [remaining, setRemaining] = useState(false);
  const [preview, setPreview] = useState<number | null>(null);
  const [drag, setDrag] = useState<number | null>(null);
  const pointer = useRef<number | null>(null);
  const time = drag === null ? Math.min(current, duration) : drag * duration;
  const fraction = (event: React.PointerEvent<HTMLInputElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return progress(event.clientX - rect.left, rect.width);
  };
  function cancel() {
    pointer.current = null;
    setDrag(null);
    setPreview(null);
  }
  const slider = <input type="range" aria-label="Playback position" aria-valuetext={formatDuration(time)}
    min={0} max={duration || 1} disabled={!duration} step={0.1} value={time}
    onPointerDown={event => {
      if (!event.isPrimary || event.button !== 0 || !duration) return;
      event.preventDefault();
      event.stopPropagation();
      pointer.current = event.pointerId;
      event.currentTarget.setPointerCapture(event.pointerId);
      setDrag(fraction(event));
      setPreview(null);
    }}
    onPointerMove={event => {
      if (pointer.current === event.pointerId) setDrag(fraction(event));
      else if (!compact && event.pointerType === 'mouse') setPreview(fraction(event));
    }}
    onPointerUp={event => {
      if (pointer.current !== event.pointerId) return;
      player().seekTo(fraction(event) * duration);
      cancel();
    }}
    onPointerCancel={cancel} onLostPointerCapture={cancel}
    onPointerLeave={() => setPreview(null)}
    onChange={event => {
      if (pointer.current === null) player().seekTo(event.target.valueAsNumber);
    }}
    style={{ backgroundSize: progress(time, duration) * 100 + '% var(--rail-height, 4px), 100% var(--rail-height, 4px)' }}
    className="w-full h-5 cursor-pointer touch-none accent-white" />;
  if (compact) return <div className="mobile-seek md:hidden absolute bottom-0 inset-x-4">{slider}</div>;
  const hint = drag ?? preview;
  return <div className={'flex w-full items-center gap-2 font-mono text-neutral-400 ' + (large ? 'flex-wrap text-xs justify-between' : 'text-[10px]')}>
    <button className="tabular-nums" title={remaining ? 'Show elapsed time' : 'Show time remaining'}
      onClick={() => setRemaining(!remaining)}>{remaining ? '−' + formatDuration(duration - time) : formatDuration(time)}</button>
    <div className={'relative flex items-center ' + (large ? 'order-first w-full' : 'flex-1 min-w-0')}>
      {slider}
      {hint !== null && <span className="absolute pointer-events-none bottom-full -translate-x-1/2 bg-neutral-800 text-white px-2 py-1 rounded-md"
        style={{ left: 'clamp(24px, ' + hint * 100 + '%, 100% - 24px)' }}>{formatDuration(hint * duration)}</span>}
    </div>
    <span>{formatDuration(duration)}</span>
  </div>;
}

function Transport({ large = false }: { large?: boolean }) {
  const playing = usePlayerStore(s => s.isPlaying);
  const waiting = usePlayerStore(s => s.buffering);
  const failed = usePlayerStore(s => s.failed);
  const shuffle = usePlayerStore(s => s.isShuffle);
  const repeat = usePlayerStore(s => s.isRepeat);
  const MainIcon = failed ? RotateCcw : waiting && playing ? Loader2 : playing ? Pause : Play;
  const RepeatIcon = repeat === 'one' ? Repeat1 : Repeat;
  const size = large ? 21 : 15;
  return <div className={'flex items-center justify-center ' + (large ? 'gap-1 min-[360px]:gap-3 sm:gap-6' : 'gap-2')}>
    <button title="Shuffle" aria-pressed={shuffle} className="icon-btn" onClick={player().toggleShuffle}><Shuffle size={size} /></button>
    <button title="Previous" className="icon-btn text-white" onClick={() => player().prevTrack()}><SkipBack size={size} fill="currentColor" /></button>
    <button title={failed ? 'Retry playback' : playing ? 'Pause' : 'Play'} onClick={player().togglePlay}
      className={'bg-white text-black rounded-full grid place-items-center hover:scale-105 active:scale-95 transition-transform ' + (large ? 'size-14 sm:size-16' : 'size-10')}>
      <MainIcon size={size} className={waiting && playing ? 'animate-spin' : failed ? '' : 'fill-current'} />
    </button>
    <button title="Next" className="icon-btn text-white" onClick={player().nextTrack}><SkipForward size={size} fill="currentColor" /></button>
    <button title={'Repeat: ' + repeat} aria-pressed={repeat !== 'none'} className="icon-btn" onClick={player().toggleRepeat}><RepeatIcon size={size} /></button>
  </div>;
}

function SleepTimer() {
  const until = usePlayerStore(s => s.sleepUntil);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (typeof until !== 'number') return;
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [until]);
  const status = typeof until === 'number' ? formatDuration(Math.ceil((until - now) / 1000)) : until === 'end' ? 'End of song' : 'Off';
  return <Sheet title={'Sleep Timer · ' + status} close={closePanel}>
    {[5, 15, 30, 45, 60].map(minutes =>
      <button key={minutes} className="menu-row" onClick={() => player().setSleepTimer(minutes * 60)}>{minutes} minutes</button>)}
    <button className="menu-row" onClick={() => player().setSleepTimer('end')}>End of current song</button>
    <button className="menu-row" onClick={() => player().setSleepTimer(null)}>Off</button>
  </Sheet>;
}

function Queue() {
  const queue = usePlayerStore(s => s.queue);
  const index = usePlayerStore(s => s.currentTrackIndex);
  const source = useRef<number | null>(null);
  const upcoming = queue.slice(index + 1);
  const track = queue[index];

  if (!track) return null;
  return <Sheet drawer title="Playing Queue" close={closePanel}>
    <div>
      <h3 className="eyebrow">Now Playing</h3>
      <div className="flex gap-3 items-center py-3">
        <div className="size-10 rounded-lg shrink-0"><Artwork track={track} /></div>
        <span className="truncate">{track.title}</span><PlayingMark track={track} />
      </div>
    </div>
    <div className="flex justify-between items-center my-2">
      <h3 className="eyebrow">Up Next ({upcoming.length})</h3>
      {!!upcoming.length && <button className="text-xs text-neutral-400 hover:text-white" onClick={player().clearUpcoming}>Clear upcoming</button>}
    </div>
    <div key={index} className="max-h-[min(45dvh,22rem)] overflow-y-auto overscroll-contain">
    {upcoming.map((item, i) => {
      const position = index + i + 1;
      return <div key={item.id} className="flex items-center border-t border-white/5 py-1"
        onDragOver={e => e.preventDefault()} onDrop={e => {
          e.preventDefault();
          if (source.current !== null) player().move(source.current, position);
          source.current = null;
        }}>
        <span draggable onDragStart={e => {
          source.current = position;
          e.dataTransfer.setData('text/plain', item.title);
        }} onDragEnd={() => { source.current = null; }} className="cursor-grab text-neutral-500 pr-1"><GripVertical size={15} /></span>
        <button className="flex-1 min-w-0 text-left text-xs py-2" onClick={() => player().playTrack(item)}>
          <span className="block truncate">{item.title}</span><span className="block truncate text-neutral-400">{item.user?.name}</span>
        </button>
        <button className="icon-btn" title="Move up" disabled={i === 0} onClick={() => player().move(position, position - 1)}><ArrowUp size={15} /></button>
        <button className="icon-btn" title="Move down" disabled={i === upcoming.length - 1} onClick={() => player().move(position, position + 1)}><ArrowDown size={15} /></button>
        <button className="icon-btn" title="Remove from queue" onClick={() => player().remove(position)}><X size={15} /></button>
      </div>;
    })}
    </div>
  </Sheet>;
}

function Cover({ track }: { track: Track }) {
  const sources = [...new Set([track.artwork?.['1000x1000'], track.artwork?.['480x480'],
    track.artwork?.['150x150'], track.user?.artwork?.['1000x1000'],
    track.user?.artwork?.['480x480'], track.user?.artwork?.['150x150']].filter(Boolean))];
  const [attempt, setAttempt] = useState(0);
  const src = sources[Math.floor(attempt / 2)];
  const sample = attempt % 2 === 0;
  const [thumbnail, setThumbnail] = useState(false);
  const [upgrades, setUpgrades] = useState<string[]>([]);

  // Older library entries stored one thumbnail under both artwork sizes.
  useEffect(() => {
    if (!thumbnail || !src) return;
    const controller = new AbortController();
    musicApi.getTrack(track.id, controller.signal).then(({ artwork }) => {
      if (controller.signal.aborted) return;
      const full = [artwork?.['1000x1000'], artwork?.['480x480']];
      setUpgrades([...new Set(full.filter((url): url is string => !!url && url !== src))]);
    }).catch(() => { /* Keep the working cover when metadata is unavailable. */ });
    return () => controller.abort();
  }, [thumbnail, src, track.id]);

  function tint(image: HTMLImageElement) {
    const frame = image.closest<HTMLElement>('.expanded-player');
    if (!frame || !sample || frame.dataset.track !== track.id) return;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 12;
    const context = canvas.getContext('2d');
    if (!context) return;
    context.drawImage(image, 0, 0, 12, 12);
    const pixels = context.getImageData(0, 0, 12, 12).data;
    const rgb = [0, 0, 0];
    let total = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      const [r, g, b, alpha] = pixels.subarray(i, i + 4);
      const weight = alpha * (Math.max(r, g, b) - Math.min(r, g, b));
      total += weight;
      rgb[0] += r * weight;
      rgb[1] += g * weight;
      rgb[2] += b * weight;
    }
    if (total) frame.style.setProperty('--tone', 'rgb(' + rgb.map(v => Math.round(v / total)).join(' ') + ')');
  }

  return <div className="np-cover">
    {src ? <img key={attempt} crossOrigin={sample ? 'anonymous' : undefined} src={src} alt={track.title}
      decoding="async" onLoad={event => {
        setThumbnail(Math.max(event.currentTarget.naturalWidth, event.currentTarget.naturalHeight) <= 200);
        event.currentTarget.classList.add('loaded');
        try { tint(event.currentTarget); } catch { /* Browser blocked pixel access. */ }
      }} onError={() => setAttempt(value => value + 1)} /> : <Music size="23%" strokeWidth={1.3} />}
    {upgrades.length > 0 && <img key={upgrades[0]} src={upgrades[0]} alt="" decoding="async" onLoad={event => {
      event.currentTarget.classList.add('loaded');
    }} onError={() => setUpgrades(urls => urls.slice(1))} />}
  </div>;
}

export function PlayerBar({ searchOpen }: { searchOpen: boolean }) {
  const track = usePlayerStore(s => s.queue[s.currentTrackIndex]);
  const expanded = usePlayerStore(s => s.expanded);
  const panel = usePlayerStore(s => s.panel);
  const timer = usePlayerStore(s => s.sleepUntil !== null);
  const toggleLike = useFavoriteAction();
  const liked = useLibraryStore(s => isFavorite(s.favorites, track?.id));
  const playing = usePlayerStore(s => s.isPlaying);
  const buffering = usePlayerStore(s => s.buffering);
  const failed = usePlayerStore(s => s.failed);
  const startY = useRef<number | null>(null);
  const expandButton = useRef<HTMLButtonElement>(null);
  const overlay = useRef<HTMLDivElement>(null);
  const cover = track?.artwork?.['480x480'] || track?.artwork?.['150x150'] || track?.artwork?.['1000x1000'];
  const hue = Array.from(track?.id || '').reduce((hash, ch) => (hash * 31 + ch.charCodeAt(0) * 137) % 360, 0);
  useEffect(() => {
    if (!expanded) return;
    const trigger = expandButton.current;
    overlay.current?.querySelector('button')?.focus();
    return () => { trigger?.focus({ preventScroll: true }); };
  }, [expanded]);
  function stop() {
    player().stopAndClose();
  }
  const MobileIcon = failed ? RotateCcw : buffering && playing ? Loader2 : playing ? Pause : Play;
  const heart = track && <button className="icon-btn" aria-pressed={liked} title={liked ? 'Unlike' : 'Like'} onClick={() => toggleLike(track)}>
    <Heart size={17} className={liked ? 'fill-rose-500 text-rose-500' : ''} />
  </button>;
  const tools = (labels = false) => <>
    <button title="Sleep Timer" aria-pressed={timer} className="icon-btn" onClick={() => usePlayerStore.setState({ panel: 'timer' })}><Timer size={17} />{labels && "Sleep Timer"}</button>
    <button title="Up Next Queue" className="icon-btn" onClick={() => usePlayerStore.setState({ panel: 'queue' })}><ListMusic size={17} />{labels && "Queue"}</button>
  </>;
  return <>
    <AnimatePresence>
      {track && <motion.div key="player" inert={expanded || searchOpen} initial={{ y: 96, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 120, opacity: 0 }}
        transition={{ type: 'spring', stiffness: 260, damping: 24 }}
        className="mini-player fixed bottom-20 md:bottom-4 left-2 right-2 sm:left-4 sm:right-4 h-20 apple-glass-pill rounded-2xl flex items-center justify-between px-2 sm:px-5 md:px-6 z-50 select-none"
        onTouchStart={e => { startY.current = (e.target as HTMLElement).closest('button,input,.mobile-seek') ? null : e.touches[0].clientY; }}
        onTouchEnd={e => { if (startY.current !== null && e.changedTouches[0].clientY - startY.current > 65) stop(); }}>
        <Timeline compact key={track.id} />
        <div className="md:hidden absolute top-1.5 left-1/2 -translate-x-1/2 w-8 h-1 bg-white/25 rounded-full" />
        <div className="flex items-center min-w-0 flex-1 md:flex-none md:w-1/4 md:min-w-40">
          <button ref={expandButton} aria-label="Expand player" title="Expand player" onClick={() => usePlayerStore.setState({ expanded: true })}
            className="flex items-center gap-2 sm:gap-3 text-left min-w-0 flex-1">
            <span className="size-10 sm:size-12 rounded-xl shrink-0"><Artwork track={track} /></span>
            <span className="overflow-hidden">
              <span className="block truncate font-bold text-xs text-white" title={track.title}>{track.title}</span>
              <span className="block text-[11px] text-neutral-400 truncate">{failed ? 'Retry playback' : track.user?.name}</span>
            </span>
          </button>
          {heart}
        </div>
        <div className="hidden md:flex flex-col items-center min-w-0 flex-1 max-w-xl px-2">
          <Transport /><Timeline key={track.id} />
        </div>
        <div className="flex items-center md:w-1/4 md:min-w-40 justify-end">
          <div className="flex md:hidden items-center">
            <button title={failed ? 'Retry playback' : playing ? 'Pause' : 'Play'} onClick={player().togglePlay} className="size-9 rounded-full bg-white text-black grid place-items-center">
              <MobileIcon size={16} className={buffering && playing ? 'animate-spin' : failed ? '' : 'fill-current'} />
            </button>
            <button className="icon-btn" title="Next" onClick={player().nextTrack}><SkipForward size={16} fill="currentColor" /></button>
          </div>
          <div className="hidden md:flex items-center">
            {tools()}
            <button className="icon-btn" title="Expand Full View" onClick={() => usePlayerStore.setState({ expanded: true })}><ChevronUp size={18} /></button>
          </div>
          <button className="icon-btn" title="Stop & Close Player" onClick={stop}><X size={17} /></button>
        </div>
      </motion.div>}
    </AnimatePresence>
    <AnimatePresence>
      {expanded && track && <motion.div ref={overlay} role="dialog" aria-modal="true" aria-label="Now playing"
        initial={{ opacity: 0, y: '100%' }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: '100%' }}
        transition={{ type: 'spring', damping: 28, stiffness: 220 }}
        onTouchStart={e => {
          startY.current = e.currentTarget.scrollTop || (e.target as HTMLElement).closest('button,input,a') ? null : e.touches[0].clientY;
        }}
        onTouchEnd={e => { if (startY.current !== null && e.changedTouches[0].clientY - startY.current > 80) collapse(); }}
        data-track={track.id}
        style={{ '--tone': 'hsl(' + hue + ' 46% 53%)' } as React.CSSProperties}
        className="expanded-player fixed inset-0 z-[100] overflow-y-auto overflow-x-hidden">
        <AnimatePresence initial={false}>
          <motion.div className="np-backdrop" key={track.id} aria-hidden="true"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.6 }}>
            {cover && <img src={cover} alt="" onError={e => { e.currentTarget.hidden = true; }} />}
          </motion.div>
        </AnimatePresence>
        <button className="icon-btn np-collapse" aria-label="Collapse player" onClick={collapse}><ChevronDown /></button>
        <div className="np-layout">
          <div className="np-art">
            <AnimatePresence initial={false}>
              <motion.div key={track.id} className="absolute inset-0" initial={{ opacity: 0, scale: .98 }}
                animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: .38 }}>
                <Cover track={track} />
              </motion.div>
            </AnimatePresence>
          </div>
          <div className="np-details">
            <div className="np-heading"><AudioLines size={19} />Now Playing</div>
            <div className="np-song">
              <div key={track.id} className="np-copy" aria-live="polite">
                <h2 title={track.title}>{track.title}</h2>
                <Artist track={track} />
              </div>
              {heart}
            </div>
            <div className="np-time"><Timeline large key={track.id} /></div>
            <div className="np-transport"><Transport large /></div>
            <div className="np-tools">{tools(true)}<TrackMenu key={track.id} track={track} /></div>
          </div>
        </div>
      </motion.div>}
    </AnimatePresence>
    {panel === 'queue' && <Queue />}
    {panel === 'timer' && <SleepTimer />}
  </>;
}
