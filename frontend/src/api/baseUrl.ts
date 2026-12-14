const configured = import.meta.env.VITE_API_URL?.trim().replace(/\/+$/, '');
const local = 'http://localhost:8080/api';
const loopback = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?(\/|$)/i;

function resolveApiBaseUrl(): string {
  if (typeof window === 'undefined') return configured || local;
  const { origin, hostname } = window.location;
  // A locally built bundle must never send a deployed user's credentials to localhost.
  const remoteBuild = import.meta.env.PROD && !loopback.test(origin);
  if (remoteBuild && (!configured || loopback.test(configured))) {
    return '/api';
  }
  const base = configured || local;
  if (loopback.test(origin) && loopback.test(base)) {
    try {
      const url = new URL(base);
      if (url.hostname !== hostname && (hostname === 'localhost' || hostname === '127.0.0.1')) {
        url.hostname = hostname;
        return url.toString().replace(/\/+$/, '');
      }
    } catch {
      // Keep original configured base URL if parsing fails.
    }
  }
  return base;
}

export const apiBaseUrl = resolveApiBaseUrl();
