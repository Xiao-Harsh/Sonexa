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

axiosClient.interceptors.request.use(config => {
  const method = (config.method ?? 'get').toUpperCase();
  // Login and registration accept JSON without the session-write header.
  const credentials = method === 'POST' && (config.url === '/auth/register' || config.url === '/auth/login');
  if (!credentials && method !== 'GET' && method !== 'HEAD') config.headers.set('X-Sonexa', '1');
  if (config.url?.startsWith('/library/')) {
    const { user } = useAuthStore.getState();
    if (!user) throw new axios.CanceledError('Session ended');
    config.headers.set('X-Sonexa-Account', String(user.id));
    Object.assign(config, { accountId: user.id });
  }
  return config;
});

axiosClient.interceptors.response.use(
  response => {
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
      if (await auth.refreshSession() &&
          useAuthStore.getState().user?.id === request.accountId) {
        return axiosClient(request);
      }
    }
    throw error;
  }
);

export default axiosClient;
