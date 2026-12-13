import { useCallback, useLayoutEffect, useRef, type MouseEvent } from 'react';
import { useLocation, useNavigate, type NavigateOptions } from 'react-router-dom';

function routeKey(url: URL) {
  const path = url.pathname.replace(/\/+$/, '') || '/';
  if (path === '/library' && url.searchParams.get('tab') === 'likes') url.searchParams.delete('tab');
  url.searchParams.sort();
  return path + '?' + url.searchParams.toString() + url.hash;
}

export function isCurrentRoute(to: string) {
  return routeKey(new URL(to, window.location.href)) === routeKey(new URL(window.location.href));
}

export function skipCurrentLink(event: MouseEvent<HTMLAnchorElement>) {
  if (!event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey &&
      event.button === 0 && isCurrentRoute(event.currentTarget.href)) event.preventDefault();
}

function useActiveEntry() {
  const { key } = useLocation();
  const active = useRef<string | null>(null);
  useLayoutEffect(() => {
    active.current = key;
    return () => { active.current = null; };
  }, [key]);

  return useCallback(() => active.current === key && (window.history.state?.key ?? 'default') === key, [key]);
}

export function useSiteNavigate() {
  const navigate = useNavigate();
  const isActive = useActiveEntry();
  return useCallback((to: string, options?: NavigateOptions) => {
    // Ignore late completions from a page the user has already left.
    if (!isActive() || isCurrentRoute(to)) return;
    if (!options && (to === '/login' || to === '/register') && isCurrentRoute('/app')) {
      navigate(to, { state: { fromHome: true } });
    } else {
      navigate(to, options);
    }
  }, [isActive, navigate]);
}

export function useSiteBack(fallback: string) {
  const navigate = useNavigate();
  const isActive = useActiveEntry();
  return useCallback(() => {
    if (!isActive()) return;
    if (window.history.state?.idx > 0) navigate(-1);
    else navigate(fallback, { replace: true });
  }, [navigate, fallback, isActive]);
}
