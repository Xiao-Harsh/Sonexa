import { useSiteNavigate, isCurrentRoute, skipCurrentLink } from '../../hooks/useSiteNavigate';
import { Artist, TrackMenu } from '../music/TrackActions';
import { PlaylistCover } from '../music/PlaylistTools';
import React, { useState, useEffect } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuthStore } from '../../store/authStore';
import {
  Home,
  Compass,
  Library,
  Shuffle,
  Plus,
  Search,
  LogOut,
  Heart,
} from 'lucide-react';
import { AudioEngine } from '../music/AudioEngine';
import { PlayerBar } from '../music/PlayerBar';
import { ErrorBoundary } from './ErrorBoundary';
import { useKeyboardControls } from '../../hooks/useKeyboardControls';
import { ToastContainer } from './ToastContainer';
import { SearchModal } from './SearchModal';
import { useLibraryStore } from '../../store/libraryStore';
import { usePlayerStore } from '../../store/playerStore';
import { musicApi } from '../../api/musicApi';
import type { Track } from '../../api/musicApi';
import { reportServerFailure, playbackFailure } from '../../store/toastStore';
import { AvatarRenderer } from '../../utils/avatars';

export const Layout: React.FC = () => {
  useKeyboardControls();
  const location = useLocation();
  const inLibrary = location.pathname.replace(/\/+$/, '') === '/library';
  const favoritesActive = inLibrary && new URLSearchParams(location.search).get('tab') === 'likes';
  const libraryActive = inLibrary && !favoritesActive;
  const expanded = usePlayerStore(state => state.expanded);
  const [offline, setOffline] = useState(!navigator.onLine);
  const scrollRef = React.useRef<HTMLElement>(null);
  const positions = React.useRef(new Map<string, number>());
  React.useLayoutEffect(() => {
    const element = scrollRef.current;
    if (!element) return;
    const savedPositions = positions.current;
    const top = savedPositions.get(location.key) ?? 0;
    element.scrollTop = top;
    const observer = new ResizeObserver(() => {
      if (element.scrollHeight - element.clientHeight >= top) {
        element.scrollTop = top;
        observer.disconnect();
      }
    });
    if (top > 0 && element.firstElementChild) observer.observe(element.firstElementChild);
    const stop = () => observer.disconnect();
    element.addEventListener('wheel', stop);
    element.addEventListener('touchstart', stop);
    return () => {
      savedPositions.set(location.key, element.scrollTop);
      if (savedPositions.size > 50) savedPositions.delete(savedPositions.keys().next().value!);
      observer.disconnect();
      element.removeEventListener('wheel', stop);
      element.removeEventListener('touchstart', stop);
    };
  }, [location.key]);
  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);
  const { logout, user, isAuthenticated, checkedSession, refreshSession } = useAuthStore();
  const navigate = useSiteNavigate();
  const playlists = useLibraryStore(state => state.playlists);
  const history = useLibraryStore(state => state.history);
  const { fetchFavorites, fetchPlaylists, fetchHistory } = useLibraryStore.getState();
  const { playTrack } = usePlayerStore.getState();
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [lastLocationKey, setLastLocationKey] = useState(location.key);
  if (lastLocationKey !== location.key) {
    setLastLocationKey(location.key);
    if (isSearchOpen) setIsSearchOpen(false);
  }
  useEffect(() => {
    const player = usePlayerStore.getState();
    if (player.expanded || player.panel) usePlayerStore.setState({ expanded: false, panel: null });
  }, [location.key]);
  const [sidebarTrending, setSidebarTrending] = useState<Track[] | null>(null);

  useEffect(() => {
    if (!checkedSession) void refreshSession();
  }, [checkedSession, refreshSession]);

  useEffect(() => {
    if (isAuthenticated) {
      fetchFavorites();
      fetchPlaylists();
      fetchHistory();
    } else {
      useLibraryStore.setState(useLibraryStore.getInitialState());
    }
  }, [isAuthenticated, user?.id, fetchFavorites, fetchPlaylists, fetchHistory]);

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 80rem)');
    let active = true;
    const loadSidebar = () => {
      if (!desktop.matches) return;
      desktop.removeEventListener('change', loadSidebar);
      musicApi.getTrendingTracks('')
        .then(data => { if (active) setSidebarTrending(data.slice(0, 5)); })
        .catch(() => { if (active) setSidebarTrending([]); });
    };
    desktop.addEventListener('change', loadSidebar);
    loadSidebar();
    return () => {
      active = false;
      desktop.removeEventListener('change', loadSidebar);
    };
  }, []);

  // Keyboard shortcut listener for ⌘ K / Ctrl K
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (!document.querySelector('dialog[open]')) {
          usePlayerStore.setState({ expanded: false });
          setIsSearchOpen(true);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleLogout = () => {
    navigate('/login', { replace: true });
    void logout();
  };

  const handleRandomPlay = async () => {
    try {
      const data = await musicApi.getTrendingTracks('');
      if (data && data.length > 0) {
        const randomIndex = Math.floor(Math.random() * data.length);
        const randomTrack = data[randomIndex];
        playTrack(randomTrack, data);
      } else {
        playbackFailure('No tracks are available to play.');
      }
    } catch (err) {
      reportServerFailure(err);
    }
  };

  return (
    <div className="flex h-[100dvh] bg-[#090909] text-white overflow-hidden select-none relative font-sans">
      {/* LEFT SIDEBAR */}
      <aside inert={expanded || isSearchOpen} className="hidden md:flex w-64 shrink-0 bg-[#0e0e0e] border-r border-white/5 p-6 flex-col justify-between relative z-20">
        <div className="space-y-7 overflow-y-auto no-scrollbar">
          {/* Logo Header */}
          <div className="flex items-center gap-3 px-1.5">
            <span className="font-black text-3xl tracking-tighter text-white uppercase">
              sonexa
            </span>
          </div>

          {/* Navigation Links */}
          <nav className="space-y-1">
            <NavLink
              to="/app"
              onClick={skipCurrentLink}
              className={({ isActive }) =>
                `flex items-center gap-3.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold tracking-wide transition-all ${isActive
                  ? 'bg-neutral-800/80 border border-white/10 text-white shadow-sm'
                  : 'text-neutral-400 hover:bg-neutral-850 hover:text-white border border-transparent'
                }`
              }
            >
              <Home className="w-4 h-4" />
              Home
            </NavLink>

            <NavLink
              to="/search"
              onClick={skipCurrentLink}
              className={({ isActive }) =>
                `flex items-center gap-3.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold tracking-wide transition-all ${isActive
                  ? 'bg-neutral-800/80 border border-white/10 text-white shadow-sm'
                  : 'text-neutral-400 hover:bg-neutral-850 hover:text-white border border-transparent'
                }`
              }
            >
              <Compass className="w-4 h-4" />
              Explore
            </NavLink>

            <Link
              to="/library"
              aria-current={libraryActive ? 'page' : undefined}
              onClick={skipCurrentLink}
              className={`flex items-center gap-3.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold tracking-wide transition-all ${libraryActive
                  ? 'bg-neutral-800/80 border border-white/10 text-white shadow-sm'
                  : 'text-neutral-400 hover:bg-neutral-850 hover:text-white border border-transparent'
                }`
              }
            >
              <Library className="w-4 h-4" />
              Library
            </Link>

            <button
              type="button"
              onClick={handleRandomPlay}
              className="w-full flex items-center gap-3.5 px-3.5 py-2.5 text-neutral-400 hover:bg-neutral-850 hover:text-white rounded-xl text-xs font-semibold cursor-pointer transition-all border border-transparent group text-left"
            >
              <Shuffle className="w-4 h-4 text-neutral-400 group-hover:text-white transition-colors" />
              Random Songs
            </button>

            <Link
              to="/library?tab=likes"
              aria-current={favoritesActive ? 'page' : undefined}
              onClick={skipCurrentLink}
              className={`flex items-center gap-3.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold tracking-wide transition-all ${favoritesActive
                  ? 'bg-neutral-800/80 border border-white/10 text-white shadow-sm'
                  : 'text-neutral-400 hover:bg-neutral-850 hover:text-white border border-transparent'
                }`
              }
            >
              <Heart className="w-4 h-4 text-rose-500 fill-rose-500/20" />
              Favorites
            </Link>
          </nav>

          {/* PLAYLISTS SECTION */}
          <div className="space-y-3 pt-4 border-t border-white/5">
            <p className="text-[10px] font-bold uppercase tracking-widest text-neutral-400 px-3">
              Playlists
            </p>
            <div className="space-y-1">
              {isAuthenticated ? (
                <>
                  {playlists.length > 0 ? (
                    playlists.map((pl) => (
                      <button
                        type="button"
                        key={pl.id}
                        onClick={() => navigate(`/playlist/${pl.id}`)}
                        className="w-full flex items-center gap-3 px-3 py-2 text-xs font-medium text-neutral-400 hover:text-white hover:bg-neutral-850 rounded-lg transition-all cursor-pointer text-left"
                      >
                        <div className="w-5 h-5 bg-neutral-800 rounded flex items-center justify-center shrink-0 text-[10px] font-bold text-neutral-400">
                          <PlaylistCover playlist={pl} />
                        </div>
                        <span className="truncate">{pl.name}</span>
                      </button>
                    ))
                  ) : (
                    <div className="px-3 py-2 text-xs text-neutral-400 font-medium">
                      No playlists created
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => navigate('/library?tab=playlists&new=1', { replace: isCurrentRoute('/library?tab=playlists') })}
                    className="flex items-center gap-2 px-3 py-2 text-xs font-medium text-neutral-400 hover:text-white transition-colors cursor-pointer w-full text-left"
                  >
                    <Plus className="w-4 h-4 text-neutral-400" />
                    New Playlist
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => navigate('/login')}
                  className="w-full text-left px-3 py-2 text-xs text-neutral-400 hover:text-white font-medium cursor-pointer transition-colors"
                >
                  Sign in to create playlists &rarr;
                </button>
              )}
            </div>
          </div>
        </div>
      </aside>

      {/* CENTER & RIGHT CONTAINER */}
      <div className="flex-1 min-w-0 flex flex-col overflow-hidden relative z-10">
        {/* TOP HEADER - Mobile Fixed Floating Pill & Desktop Glass Header */}
        <header inert={expanded || isSearchOpen} className="shrink-0 z-40 transition-all md:relative fixed top-0 left-0 right-0">
          {/* MOBILE VIEW (< md): Floating Pill Navbar pinned at top */}
          <div className="md:hidden px-3 sm:px-4 pt-2.5 sm:pt-3 pb-2">
            <div className="flex items-center justify-between gap-2.5 sm:gap-3 apple-glass-pill rounded-full px-3.5 sm:px-5 py-2 sm:py-2.5">
              {/* Left Brand Wordmark */}
              <button
                onClick={() => navigate('/app')}
                className="font-black text-base sm:text-[18px] tracking-[-0.03em] text-white uppercase cursor-pointer shrink-0 hover:opacity-85 transition-opacity"
              >
                SONEXA
              </button>

              {/* Right Side Actions: Search Icon (on left side of sign in) + Sign In / User */}
              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                {/* Search Icon with authentic hover effect */}
                <button
                  onClick={() => setIsSearchOpen(true)}
                  className="p-1.5 sm:p-2 text-neutral-400 hover:text-white hover:bg-white/10 active:scale-95 rounded-full transition-all cursor-pointer"
                  title="Search (Ctrl+K)"
                  aria-label="Search"
                >
                  <Search className="w-4 h-4" />
                </button>

                {/* Sign In / Profile Button */}
                {isAuthenticated ? (
                  <button
                    type="button"
                    onClick={() => navigate('/profile')}
                    className="flex items-center gap-1.5 p-0.5 hover:bg-white/10 rounded-full cursor-pointer transition-all active:scale-95"
                    title="View Profile"
                    aria-label="View Profile"
                  >
                    <div className="w-7 h-7 rounded-full overflow-hidden shadow-md select-none">
                      <AvatarRenderer avatarKey={user?.avatar || 'mascot1'} />
                    </div>
                  </button>
                ) : (
                  <button
                    onClick={() => navigate('/login')}
                    className="px-3 sm:px-4 py-1.5 bg-white hover:bg-neutral-200 text-black text-xs font-bold rounded-full transition-all cursor-pointer shadow-md active:scale-95"
                  >
                    Sign In
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* DESKTOP VIEW (>= md): Full-width glass header with search trigger */}
          <div className="hidden md:flex h-16 border-b border-white/5 px-4 lg:px-8 items-center justify-between bg-[#090909]/80 backdrop-blur-md">
            {/* Search bar trigger */}
            <button
              type="button"
              onClick={() => setIsSearchOpen(true)}
              className="flex items-center gap-3 px-4 py-2 bg-[#141414] border border-white/5 hover:border-white/10 rounded-full w-full max-w-md cursor-pointer transition-all text-neutral-400 text-xs font-medium text-left"
            >
              <Search className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
              <span className="truncate">Search songs, artists...</span>
              <span className="ml-auto px-2 py-0.5 bg-neutral-800 text-[10px] font-bold text-neutral-400 rounded-md border border-white/5">
                Ctrl K
              </span>
            </button>

            {/* Right Header Actions: User Profile or Sign In CTA */}
            <div className="flex items-center gap-3">
              {isAuthenticated ? (
                <>
                  <button
                    type="button"
                    onClick={() => navigate('/profile')}
                    className="flex items-center gap-2 px-2 py-1 hover:bg-neutral-850 rounded-full cursor-pointer transition-all border border-transparent hover:border-white/5"
                    title="View Profile"
                    aria-label="View Profile"
                  >
                    <div className="w-7 h-7 rounded-full overflow-hidden flex items-center justify-center shadow-md select-none">
                      <AvatarRenderer avatarKey={user?.avatar || 'mascot1'} />
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={handleLogout}
                    className="p-2 text-neutral-400 hover:text-rose-400 hover:bg-neutral-850 rounded-full transition-all cursor-pointer"
                    title="Sign Out"
                    aria-label="Sign Out"
                  >
                    <LogOut className="w-4 h-4" />
                  </button>
                </>
              ) : (
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => navigate('/login')}
                    className="px-4 py-2 bg-white hover:bg-neutral-200 text-black text-xs font-bold rounded-full transition-all cursor-pointer shadow-md"
                  >
                    Sign In
                  </button>
                  <button
                    onClick={() => navigate('/register')}
                    className="px-4 py-2 text-neutral-400 hover:text-white text-xs font-semibold transition-colors cursor-pointer"
                  >
                    Sign Up
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* MAIN BODY (Center Canvas + Right Sidebar) */}
        <div className="flex-1 flex overflow-hidden">
          {/* MAIN CONTENT AREA */}
          <main inert={expanded || isSearchOpen} ref={scrollRef} className="flex-1 min-w-0 overflow-y-auto p-3.5 sm:p-6 md:p-8 pt-16 sm:pt-20 md:pt-8 pb-44 sm:pb-36 md:pb-32 overscroll-contain">
            <div className="max-w-[1800px] mx-auto w-full">
              <ErrorBoundary key={location.pathname}>
                <Outlet />
              </ErrorBoundary>
            </div>
          </main>

          {/* RIGHT SIDEBAR PANEL */}
          <aside inert={expanded || isSearchOpen} className="hidden xl:block w-72 2xl:w-80 shrink-0 bg-[#090909] border-l border-white/5 p-6 overflow-y-auto space-y-7 no-scrollbar pb-32">
            {/* Recently Played / User History */}
            <div className="space-y-4 text-left">
              <div className="flex items-center justify-between">
                <h2 className="font-bold text-sm text-white tracking-tight">Recently Played</h2>
                {isAuthenticated && (
                  <button type="button" onClick={() => navigate('/profile')} className="text-xs font-medium text-neutral-400 hover:text-white cursor-pointer transition-colors">
                    View all
                  </button>
                )}
              </div>

              {isAuthenticated ? (
                <div className="space-y-2">
                  {history.length > 0 ? (
                    history.slice(0, 5).map((item, index) => (
                      <div
                        key={item.id + index}
                        className="flex items-center justify-between p-2 hover:bg-[#141414] rounded-xl transition-all cursor-pointer group"
                        onClick={() => playTrack(item, history)}
                      >
                        <div className="flex items-center gap-3 overflow-hidden">
                          <div className="w-10 h-10 bg-neutral-850 rounded-lg overflow-hidden shrink-0 border border-white/5 flex items-center justify-center relative">
                            <span className="text-sm absolute inset-0 m-auto flex items-center justify-center">🎵</span>
                            {item.artwork?.['150x150'] && (
                              <img
                                src={item.artwork['150x150']}
                                alt={item.title}
                                width={40}
                                height={40}
                                loading="lazy"
                                decoding="async"
                                className="w-full h-full object-cover relative z-10"
                                onError={(e) => {
                                  e.currentTarget.style.display = 'none';
                                }}
                              />
                            )}
                          </div>
                          <div className="overflow-hidden text-left">
                            <p className="text-xs font-semibold text-white truncate">{item.title}</p>
                            <p className="text-[10px] text-neutral-400 truncate"><Artist track={item} /></p>
                          </div>
                        </div>
                        <TrackMenu track={item} />
                      </div>
                    ))
                  ) : (
                    <div className="p-4 bg-[#141414] border border-white/5 rounded-2xl text-center text-xs text-neutral-400 font-medium">
                      No recently played tracks yet
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-4 bg-[#141414] border border-white/5 rounded-2xl space-y-3 text-left">
                  <h3 className="font-bold text-xs text-white">Save your music</h3>
                  <p className="text-[11px] text-neutral-400 leading-relaxed">
                    Sign in to track your recently played songs, favorite tracks, and playlists across sessions.
                  </p>
                  <button
                    onClick={() => navigate('/login')}
                    className="w-full py-2 bg-white hover:bg-neutral-200 text-black text-xs font-bold rounded-full transition-all cursor-pointer shadow-md"
                  >
                    Sign In / Sign Up
                  </button>
                </div>
              )}
            </div>

            {/* Trending Now */}
            <div className="space-y-4 text-left">
              <div className="flex items-center justify-between">
                <h2 className="font-bold text-sm text-white tracking-tight">Trending Now</h2>
                <button type="button" onClick={() => navigate('/search')} className="text-xs font-medium text-neutral-400 hover:text-white cursor-pointer transition-colors">
                  View all
                </button>
              </div>
              <div className="space-y-2">
                {sidebarTrending?.length ? (
                  sidebarTrending.map((item, idx) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between p-2 hover:bg-[#141414] rounded-xl transition-all cursor-pointer group"
                      onClick={() => {
                        playTrack(item, sidebarTrending);
                      }}
                    >
                      <div className="flex items-center gap-3 overflow-hidden">
                        <span className="text-xs font-mono text-neutral-400 shrink-0 w-5 text-center font-bold">
                          {`0${idx + 1}`}
                        </span>
                        <div className="w-9 h-9 bg-neutral-850 rounded-lg overflow-hidden shrink-0 border border-white/5 flex items-center justify-center relative">
                          <span className="text-xs absolute inset-0 m-auto flex items-center justify-center">🔥</span>
                          {item.artwork?.['150x150'] && (
                            <img
                              src={item.artwork['150x150']}
                              alt={item.title}
                              width={36}
                              height={36}
                              loading="lazy"
                              decoding="async"
                              className="w-full h-full object-cover relative z-10"
                              onError={(e) => {
                                e.currentTarget.style.display = 'none';
                              }}
                            />
                          )}
                        </div>
                        <div className="overflow-hidden text-left">
                          <p className="text-xs font-semibold text-white truncate">{item.title}</p>
                          <p className="text-[10px] text-neutral-400 truncate"><Artist track={item} /></p>
                        </div>
                      </div>
                      <TrackMenu track={item} />
                    </div>
                  ))
                ) : (
                  <div className="p-4 bg-[#141414] border border-white/5 rounded-2xl text-center text-xs text-neutral-400 font-medium">
                    {sidebarTrending === null ? 'Loading trending tracks...' : 'Trending tracks unavailable'}
                  </div>
                )}
              </div>
            </div>
          </aside>
        </div>
      </div>

      {/* OVERLAY & AUDIO COMPONENTS */}
      {offline && <div role="status" className="fixed top-3 z-[180] left-1/2 -translate-x-1/2 bg-neutral-800 rounded-full py-2 px-4 text-xs">You’re offline</div>}
      <AudioEngine />
      <PlayerBar searchOpen={isSearchOpen} />
      <ToastContainer />
      {isSearchOpen && <SearchModal isOpen onClose={() => setIsSearchOpen(false)} />}

      {/* MOBILE BOTTOM NAVIGATION */}
      <nav inert={expanded || isSearchOpen} className="md:hidden fixed bottom-0 left-0 right-0 h-16 apple-glass-bar flex items-center justify-around z-40 px-6">
        <NavLink
          to="/app"
          onClick={skipCurrentLink}
          className={({ isActive }) =>
            `flex flex-col items-center gap-1.5 transition-colors ${isActive ? 'text-white font-bold' : 'text-neutral-400'
            }`
          }
        >
          <Home className="w-5 h-5" />
          <span className="text-[9px] font-bold uppercase tracking-wider">Home</span>
        </NavLink>

        <NavLink
          to="/search"
          onClick={skipCurrentLink}
          className={({ isActive }) =>
            `flex flex-col items-center gap-1.5 transition-colors ${isActive ? 'text-white font-bold' : 'text-neutral-400'
            }`
          }
        >
          <Compass className="w-5 h-5" />
          <span className="text-[9px] font-bold uppercase tracking-wider">Explore</span>
        </NavLink>

        <NavLink
          to="/library"
          onClick={skipCurrentLink}
          className={({ isActive }) =>
            `flex flex-col items-center gap-1.5 transition-colors ${isActive ? 'text-white font-bold' : 'text-neutral-400'
            }`
          }
        >
          <Library className="w-5 h-5" />
          <span className="text-[9px] font-bold uppercase tracking-wider">Library</span>
        </NavLink>
      </nav>
    </div>
  );
};
