const configured = import.meta.env.VITE_API_URL?.trim().replace(/\/+$/, '');
const local = 'http://localhost:8080/api';
const loopback = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?(\/|$)/i;

// A locally built bundle must never send a deployed user's credentials to localhost.
const remoteBuild = import.meta.env.PROD && !loopback.test(window.location.origin);
export const apiBaseUrl = remoteBuild && (!configured || loopback.test(configured))
  ? '/api'
  : configured || local;
