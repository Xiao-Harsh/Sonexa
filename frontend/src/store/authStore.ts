import { create } from 'zustand';
import { useToastStore } from './toastStore';
import { usePlayerStore } from './playerStore';
import axiosClient from '../api/axiosClient';

interface User {
  id: number;
  email: string;
  username: string;
  avatar?: string;
}

interface AuthState {
  user: User | null;
  accessToken: string | null;
  isAuthenticated: boolean;
  checkedSession: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<boolean>;
  updateAvatar: (avatar: string) => void;
}

const signedOut = { user: null, accessToken: null, isAuthenticated: false };
let refreshing: Promise<boolean> | null = null;
let sessionVersion = 0;

function invalidateRefresh() {
  sessionVersion++;
  refreshing = null;
}

function sessionData({ user, accessToken }: { user: User; accessToken: string }) {
  let avatar = 'mascot1';
  try {
    avatar = localStorage.getItem(`sonexa:avatar:${user.username}`) || avatar;
  } catch {
    // Storage may be unavailable in private browsing.
  }
  return { user: { ...user, avatar }, accessToken, isAuthenticated: true };
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  accessToken: null,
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
      const err = error as { response?: { data?: { error?: { message?: string } } }; message?: string };
      throw new Error(err.response?.data?.error?.message || err.message || 'Login failed', { cause: error });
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
      const err = error as { response?: { data?: { error?: { message?: string } } }; message?: string };
      throw new Error(err.response?.data?.error?.message || err.message || 'Registration failed', { cause: error });
    }
  },

  logout: async () => {
    invalidateRefresh();
    usePlayerStore.getState().stopAndClose();
    useToastStore.getState().dismiss();
    set({ isLoading: true });
    try {
      await axiosClient.post('/auth/logout');
    } catch (error) {
      console.error('Logout error on backend:', error);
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
    }).catch(() => {
      if (version === sessionVersion) set(signedOut);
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
