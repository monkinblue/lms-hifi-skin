import React from 'react';
import { AlertCircle, CheckCircle2, Info, TriangleAlert, X } from 'lucide-react';
import type { StatusLogEntry } from '@/lms/types';

export interface ToastAnnouncerProps {
  toasts: StatusLogEntry[];
  onDismiss: (id: string) => void;
}

const levelBadgeClass: Record<StatusLogEntry['level'], string> = {
  info: 'hifi-badge',
  success: 'hifi-badge hifi-badge-lamp',
  warn: 'hifi-badge',
  error: 'hifi-badge hifi-badge-danger',
};

const LevelIcon: React.FC<{ level: StatusLogEntry['level'] }> = ({ level }) => {
  switch (level) {
    case 'success':
      return <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />;
    case 'warn':
      return <TriangleAlert className="h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />;
    case 'error':
      return <AlertCircle className="h-4 w-4 shrink-0 text-red-400" aria-hidden="true" />;
    default:
      return <Info className="h-4 w-4 shrink-0 text-[var(--hifi-lamp)]" aria-hidden="true" />;
  }
};

/**
 * Single centralized `aria-live="polite"` toast stack positioned cleanly above the bottom
 * HiFiTransportBar volume fader on both mobile and desktop viewports.
 */
export const ToastAnnouncer: React.FC<ToastAnnouncerProps> = ({ toasts, onDismiss }) => {
  return (
    <div
      aria-live="polite"
      aria-atomic="false"
      className="pointer-events-none fixed right-[max(0.75rem,env(safe-area-inset-right,0px))] bottom-[calc(14rem+env(safe-area-inset-bottom,0px))] z-40 flex w-[min(22rem,calc(100vw-1.5rem))] flex-col gap-2 sm:right-[max(2.5rem,env(safe-area-inset-right,0px))]"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className="hifi-glass-bay pointer-events-auto flex items-start gap-2.5 rounded-md px-3 py-2.5 shadow-xl"
        >
          <div className="mt-0.5">
            <LevelIcon level={toast.level} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <span className={`${levelBadgeClass[toast.level]} text-[10px]`}>
                {toast.source}
              </span>
            </div>
            <p className="mt-1 text-xs leading-snug text-slate-100">{toast.message}</p>
          </div>
          <button
            type="button"
            onClick={() => onDismiss(toast.id)}
            aria-label={`Dismiss notification: ${toast.message}`}
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-slate-300 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      ))}
    </div>
  );
};
