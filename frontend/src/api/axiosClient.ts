import axios from 'axios';
import { apiBaseUrl } from './baseUrl';
import { useAuthStore } from '../store/authStore';

const axiosClient = axios.create({
  baseURL: apiBaseUrl,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 25000,
  withCredentials: true,
});

let refreshGeneration = 0;
axiosClient.interceptors.request.use(config => {
  const method = (config.method ?? 'get').toUpperCase();
  // Login and registration accept JSON without the session-write header.
  const credentials = method === 'POST' && (config.url === '/auth/register' || config.url === '/auth/login');
  if (!credentials && method !== 'GET' && method !== 'HEAD') config.headers.set('X-Sonexa', '1');
  if (config.url?.startsWith('/library/')) {
    const { user } = useAuthStore.getState();
    if (!user) throw new axios.CanceledError('Session ended');
    config.headers.set('X-Sonexa-Account', String(user.id));
    Object.assign(config, { accountId: user.id, refreshGeneration });
  }
  if (import.meta.env.SONEXA_SESSION_PROXY && /^\/(auth|library)\//.test(config.url ?? '')) {
    config.params = { ...config.params, route: config.url };
    config.baseURL = '/api';
    config.url = '/session';
    config.headers.set('X-Sonexa', '1');
    config.timeout = 50000;
  }
  return config;
});

axiosClient.interceptors.response.use(
  response => {
    if ((response.config.url === '/auth/refresh' || response.config.params?.route === '/auth/refresh') &&
        response.data?.success) refreshGeneration++;
    const config = response.config as typeof response.config & { accountId?: number };
    if (config.accountId != null && config.accountId !== useAuthStore.getState().user?.id) {
      throw new axios.CanceledError('Session changed');
    }
    return response;
  },
  async error => {
    const request = error.config;
    const auth = useAuthStore.getState();
    if (error.response?.status === 401 && request?.accountId && !request._retry &&
        auth.user?.id === request.accountId) {
      request._retry = true;
      if ((request.refreshGeneration !== refreshGeneration || await auth.refreshSession()) &&
          useAuthStore.getState().user?.id === request.accountId) {
        return axiosClient(request);
      }
    }
    throw error;
  }
);

export default axiosClient;
