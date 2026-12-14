import { create } from 'zustand';
import { isAxiosError } from 'axios';
import { useToastStore } from './toastStore';
import { usePlayerStore } from './playerStore';
import axiosClient from '../api/axiosClient';

// Axios errors include request bodies. Only pass the public message to the form.
function authError(error: unknown, fallback: string) {
  const err = error as { code?: string; response?: { status: number; data?: { error?: { message?: string } } } };
  if (err.code === 'ERR_NETWORK') return new Error('Unable to reach Sonexa. Check your connection and try again.');
  if (err.code === 'ECONNABORTED') return new Error('Sonexa took too long to respond. Please try again.');
  if (err.response?.status === 403) return new Error('Request blocked. Refresh the page and try again.');
  const message = err.response?.data?.error?.message;
  return new Error(typeof message === 'string' && message ? message : fallback);
}

interface User {
  id: number;
  email: string;
  username: string;
  avatar?: string;
}

interface AuthState {
  user: User | null;
  isAuthenticated: boolean;
  checkedSession: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<boolean>;
  updateAvatar: (avatar: string) => void;
}

const signedOut = { user: null, isAuthenticated: false };
let refreshing: Promise<boolean> | null = null;
let sessionVersion = 0;

function invalidateRefresh() {
  sessionVersion++;
  refreshing = null;
}

function sessionData({ user }: { user: User }) {
  let avatar = 'mascot1';
  try {
    avatar = localStorage.getItem(`sonexa:avatar:${user.username}`) || avatar;
  } catch {
    // Storage may be unavailable in private browsing.
  }
  return { user: { ...user, avatar }, isAuthenticated: true };
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  isAuthenticated: false,
  isLoading: false,
  checkedSession: false,

  login: async (email, password) => {
    set({ isLoading: true });
    try {
      const response = await axiosClient.post('/auth/login', { email, password });
      if (response.data && response.data.success) {
        invalidateRefresh();
        set({ ...sessionData(response.data.data), isLoading: false, checkedSession: true });
      } else {
        throw new Error(response.data.error?.message || 'Login failed');
      }
    } catch (error) {
      set({ isLoading: false });
      throw authError(error, 'Login failed');
    }
  },

  register: async (email, username, password) => {
    set({ isLoading: true });
    try {
      const response = await axiosClient.post('/auth/register', { email, username, password });
      set({ isLoading: false });
      if (!response.data || !response.data.success) {
        throw new Error(response.data.error?.message || 'Registration failed');
      }
    } catch (error) {
      set({ isLoading: false });
      throw authError(error, 'Registration failed');
    }
  },

  logout: async () => {
    invalidateRefresh();
    usePlayerStore.getState().stopAndClose();
    useToastStore.getState().dismiss();
    set({ ...signedOut, isLoading: true, checkedSession: true });
    try {
      await axiosClient.post('/auth/logout');
    } catch {
      // Still clear local state if the server is unavailable.
    } finally {
      set({ ...signedOut, isLoading: false, checkedSession: true });
    }
  },

  refreshSession: () => {
    if (refreshing) return refreshing;
    const version = sessionVersion;
    refreshing = axiosClient.post('/auth/refresh').then(({ data }) => {
      if (version !== sessionVersion || !data.success) return false;
      const session = sessionData(data.data);
      const current = get().user;
      if (current?.avatar && current.id === session.user.id && current.username === session.user.username) {
        session.user.avatar = current.avatar;
      }
      set(session);
      return true;
    }).catch(error => {
      // A network switch or a sleeping server is not a rejection of the session.
      if (version === sessionVersion && isAxiosError(error) &&
          (error.response?.status === 401 || error.response?.status === 403)) set(signedOut);
      return false;
    }).finally(() => {
      if (version === sessionVersion) {
        refreshing = null;
        set({ checkedSession: true });
      }
    });
    return refreshing;
  },

  updateAvatar: (avatar) => {
    const { user } = get();
    if (!user || user.avatar === avatar) return;
    set({ user: { ...user, avatar } });
    try {
      localStorage.setItem(`sonexa:avatar:${user.username}`, avatar);
    } catch {
      // Keep the selection in memory when browser storage is blocked.
    }
  }
}));
