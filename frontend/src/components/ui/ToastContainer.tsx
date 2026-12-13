import { useEffect } from 'react';
import { XCircle } from 'lucide-react';
import { useToastStore } from '../../store/toastStore';

export function ToastContainer() {
  const { failure, dismiss } = useToastStore();
  useEffect(() => {
    if (!failure) return;
    const timer = setTimeout(dismiss, failure.retry ? 6500 : 4500);
    return () => clearTimeout(timer);
  }, [failure, dismiss]);

  if (!failure) return null;
  return (
    <div role="alert" className="fixed top-6 right-4 sm:right-6 z-[300] flex items-center gap-3 w-[calc(100vw-2rem)] max-w-sm px-4 py-3 bg-neutral-900/95 border border-white/10 rounded-2xl shadow-2xl text-neutral-100 text-xs font-semibold animate-in fade-in slide-in-from-top-3 duration-200">
      <XCircle className="size-4 text-rose-500 shrink-0" />
      <span className="min-w-0 break-words flex-1">{failure.message}</span>
      {failure.retry && <button className="underline p-1" onClick={() => {
        dismiss();
        failure.retry?.();
      }}>Retry</button>}
    </div>
  );
}
