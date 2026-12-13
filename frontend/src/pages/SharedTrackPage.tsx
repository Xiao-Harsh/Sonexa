import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { musicApi, type Track } from '../api/musicApi';
import { Artist, Artwork, Skeletons, TrackMenu } from '../components/music/TrackActions';
import { usePlayerStore } from '../store/playerStore';

export function SharedTrackPage() {
  const { id } = useParams();
  return <SharedTrack key={id} id={id || ''} />;
}

function SharedTrack({ id }: { id: string }) {
  const [track, setTrack] = useState<Track | null>();
  const [attempt, setAttempt] = useState(0);
  const playing = usePlayerStore(s => s.queue[s.currentTrackIndex]?.id === id && s.isPlaying);
  useEffect(() => {
    const controller = new AbortController();
    musicApi.getTrack(id, controller.signal).then(setTrack).catch(() => {
      if (!controller.signal.aborted) setTrack(null);
    });
    return () => controller.abort();
  }, [id, attempt]);
  if (track === undefined) return <Skeletons />;
  if (!track) return <div className="space-y-4 py-16 text-center">
    <p>Unable to load this song.</p>
    <button className="pill" onClick={() => { setTrack(undefined); setAttempt(attempt + 1); }}>Retry</button>
  </div>;
  return <div className="flex flex-col sm:flex-row gap-6 sm:items-end text-left">
    <div className="aspect-square w-full max-w-64 rounded-2xl"><Artwork track={track} /></div>
    <div className="space-y-4 min-w-0">
      <h1 className="font-bold text-3xl break-words">{track.title}</h1>
      <Artist track={track} />
      <div className="flex gap-3">
        <button className="pill" onClick={() => {
          const state = usePlayerStore.getState();
          if (state.queue[state.currentTrackIndex]?.id === track.id) state.togglePlay();
          else state.playTrack(track);
        }}>{playing ? 'Pause' : 'Play'}</button>
        <TrackMenu track={track} />
      </div>
    </div>
  </div>;
}
