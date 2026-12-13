import axios from 'axios';
import { useAuthStore } from '../store/authStore';

const axiosClient = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:8080/api',
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 25000,
  withCredentials: true,
});

axiosClient.interceptors.request.use(config => {
  if (config.url?.startsWith('/library/')) {
    const { accessToken, user } = useAuthStore.getState();
    if (!accessToken || !user) throw new axios.CanceledError('Session ended');
    config.headers.Authorization = `Bearer ${accessToken}`;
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
      const alreadyRefreshed = request.headers.Authorization !== `Bearer ${auth.accessToken}`;
      if ((alreadyRefreshed || await auth.refreshSession()) &&
          useAuthStore.getState().user?.id === request.accountId) {
        return axiosClient(request);
      }
    }
    throw error;
  }
);

export default axiosClient;
