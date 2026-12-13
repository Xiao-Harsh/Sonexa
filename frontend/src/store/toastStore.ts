import axios from 'axios';
import { create } from 'zustand';

type Failure = { kind: 'playback' | 'server'; message: string; retry?: () => void };

interface ToastState {
  failure: Failure | null;
  dismiss: () => void;
}

export const useToastStore = create<ToastState>(() => ({
  failure: null,
  dismiss: () => useToastStore.setState({ failure: null }),
}));

export function playbackFailure(message: string, retry?: () => void) {
  useToastStore.setState({ failure: { kind: 'playback', message, retry } });
}

export function reportServerFailure(error: unknown) {
  if (!axios.isAxiosError(error) || axios.isCancel(error) || useToastStore.getState().failure) return;
  const status = error.response?.status;
  if (status ? status < 500 : !['ERR_NETWORK', 'ECONNABORTED', 'ETIMEDOUT'].includes(error.code ?? '')) return;
  const message = status ? 'Sonexa is temporarily unavailable. Try again shortly.'
    : 'Couldn’t reach Sonexa. Check your connection and try again.';
  useToastStore.setState({ failure: { kind: 'server', message } });
}
