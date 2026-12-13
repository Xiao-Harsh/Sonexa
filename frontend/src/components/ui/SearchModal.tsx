import { useSiteNavigate } from '../../hooks/useSiteNavigate';
import React, { useState, useEffect, useRef } from 'react';
import { Search, X, Loader2, Music } from 'lucide-react';
import { musicApi } from '../../api/musicApi';
import type { Track } from '../../api/musicApi';
import { usePlayerStore } from '../../store/playerStore';
import { getSearchHistory, saveSearchQuery, removeSearchQuery, clearSearchHistory } from '../../utils/searchHistory';

interface SearchModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const SearchModal: React.FC<SearchModalProps> = ({ isOpen, onClose }) => {
  const [highlight, setHighlight] = useState(-1);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Track[]>([]);
  const [loading, setLoading] = useState(false);
  const { playTrack } = usePlayerStore.getState();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const navigate = useSiteNavigate();
  const [historyList, setHistoryList] = useState<string[]>([]);

  useEffect(() => {
    if (isOpen) {
      const timer = setTimeout(() => {
        setHistoryList(getSearchHistory());
        inputRef.current?.focus();
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [isOpen]);

  // Escape key global listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    if (isOpen) {
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const handleQueryChange = (val: string) => {
    setQuery(val);
    setHighlight(-1);
    setFailed(false);
    setResults([]);
    setLoading(!!val.trim());

  };

  useEffect(() => {
    if (!isOpen || !query.trim()) return;
    const controller = new AbortController();

    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const data = await musicApi.searchTracks(query, 20, 0, controller.signal);
        if (controller.signal.aborted) return;
        setResults(data);
      } catch (err) {
        if (controller.signal.aborted) return;
        setFailed(true);
        setResults([]);
        console.error('Search error:', err);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 300);

    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [query, isOpen]);

  const handleSearchSubmit = () => {
    if (query.trim()) {
      saveSearchQuery(query.trim());
      navigate(`/search?q=${encodeURIComponent(query.trim())}`);
      onClose();
    }
  };

  function choose(index: number) {
    if (!query.trim() && historyList[index]) {
      navigate('/search?q=' + encodeURIComponent(historyList[index]));
      onClose();
      return;
    }
    if (!results[index]) return handleSearchSubmit();
    saveSearchQuery(query);
    playTrack(results[index], results);
    onClose();
  }

  if (!isOpen) return null;

  return (
    <div data-search-modal role="dialog" aria-label="Search music" aria-modal="true"
      className="fixed inset-0 z-[100] bg-black/80 backdrop-blur-md flex items-start justify-center pt-3 sm:pt-16 md:pt-20 p-2.5 sm:p-4 animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div 
        className="w-full max-w-2xl bg-[#141414] border border-white/10 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[88vh] sm:max-h-[80vh] text-left animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-3.5 sm:p-4 border-b border-white/5 flex items-center gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={handleSearchSubmit}
            className="p-1 hover:bg-white/5 rounded-lg text-neutral-400 hover:text-white transition-colors cursor-pointer shrink-0"
            title="Search on Explore Page"
          >
            <Search className="w-5 h-5" />
          </button>
          <input
            ref={inputRef}
            type="text" maxLength={200}
            value={query}
            onChange={(e) => handleQueryChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return;
              if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault();
                const count = query.trim() ? results.length : historyList.length;
                if (!count) return;
                const next = e.key === 'ArrowDown' ? (highlight + 1) % count : highlight <= 0 ? count - 1 : highlight - 1;
                setHighlight(next);
                document.getElementById('quick-' + next)?.scrollIntoView({ block: 'nearest' });
              } else if (e.key === 'Enter') {
                choose(highlight);
              }
            }}
            aria-label="Search songs and artists"
            placeholder="Search songs, artists..."
            className="w-full bg-transparent text-white placeholder-neutral-500 text-xs sm:text-sm font-medium outline-none"
          />
          {query && (
            <button
              type="button"
              aria-label="Clear search" onClick={() => handleQueryChange('')}
              className="p-1 text-neutral-500 hover:text-white transition-colors cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onClose();
            }}
            className="px-2 sm:px-2.5 py-1 bg-neutral-800 hover:bg-neutral-700 rounded-lg text-[11px] sm:text-xs font-semibold text-neutral-400 hover:text-white transition-all cursor-pointer border border-white/5 shrink-0"
          >
            ESC
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-2">
          {failed ? <p role="alert" className="p-4 text-sm text-neutral-400">Search unavailable. Check your connection.</p> : loading ? (
            <div className="flex items-center justify-center py-12 text-neutral-500 gap-2">
              <Loader2 className="w-5 h-5 text-white animate-spin" />
              <span className="text-xs font-medium">Searching Audius...</span>
            </div>
          ) : results.length > 0 ? (
            <div className="space-y-1">
              <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 px-3 py-1">Tracks</p>
              {results.map((track, index) => (
                <div
                  key={track.id}
                  id={'quick-' + index}
                  role="button" tabIndex={0}
                  style={{ background: highlight === index ? '#262626' : undefined }}
                  onKeyDown={e => { if (e.key === 'Enter') choose(index); }}
                  onClick={() => choose(index)}
                  className="flex items-center justify-between p-2.5 sm:p-3 hover:bg-white/5 rounded-xl transition-all cursor-pointer group"
                >
                  <div className="flex items-center gap-2.5 sm:gap-3 overflow-hidden flex-1 min-w-0 mr-2">
                    <div className="w-9 h-9 sm:w-10 sm:h-10 bg-neutral-800 rounded-lg overflow-hidden shrink-0 flex items-center justify-center border border-white/5 relative">
                      <Music className="w-4 h-4 text-neutral-500 absolute inset-0 m-auto" />
                      {track.artwork?.["150x150"] && (
                        <img
                          src={track.artwork["150x150"]}
                          alt={track.title}
                          className="w-full h-full object-cover relative z-10"
                          onError={(e) => {
                            e.currentTarget.style.display = 'none';
                          }}
                        />
                      )}
                    </div>
                    <div className="overflow-hidden text-left flex-1 min-w-0">
                      <p className="text-xs sm:text-sm font-semibold text-white truncate group-hover:text-white">
                        {track.title || 'Untitled Track'}
                      </p>
                      <p className="text-[11px] sm:text-xs text-neutral-400 truncate mt-0.5">
                        {track.user?.name || 'Artist'}
                      </p>
                    </div>
                  </div>
                  <span className="text-xs text-neutral-500 group-hover:text-white font-medium shrink-0">Play ▶</span>
                </div>
              ))}
            </div>
          ) : query.trim() ? (
            <div className="text-center py-12 text-neutral-500 text-xs font-medium">
              No results found for "{query}"
            </div>
          ) : (
            <div className="space-y-4 py-2 text-left">
              {historyList.length > 0 ? (
                <div>
                  <div className="flex items-center justify-between px-3 mb-2">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">Recent Searches</p>
                    <button 
                      onClick={() => {
                        clearSearchHistory();
                        setHistoryList([]);
                      }}
                      className="text-[10px] text-neutral-500 hover:text-white transition-colors cursor-pointer"
                    >
                      Clear All
                    </button>
                  </div>
                  <div className="space-y-1">
                    {historyList.map((item, idx) => (
                      <div 
                        key={item}
                        id={'quick-' + idx}
                        style={{ background: highlight === idx ? '#262626' : undefined }}
                        onClick={() => {
                          setQuery(item);
                          saveSearchQuery(item);
                          navigate(`/search?q=${encodeURIComponent(item)}`);
                          onClose();
                        }}
                        className="flex items-center gap-3 px-3 py-2.5 hover:bg-white/5 rounded-xl transition-all cursor-pointer text-sm font-semibold text-neutral-350 hover:text-white"
                      >
                        <Search className="w-4 h-4 text-neutral-500 shrink-0" />
                        <span className="truncate flex-1">{item}</span>
                        <button aria-label={'Remove ' + item} className="icon-btn" onClick={e => {
                          e.stopPropagation();
                          setHistoryList(removeSearchQuery(item));
                          setHighlight(-1);
                        }}><X size={14} /></button>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="text-center py-12 text-neutral-500 text-xs font-medium">
                  Type to search music on the Audius network
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
