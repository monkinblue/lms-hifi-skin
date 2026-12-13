import React, { useEffect, useState } from 'react';
import {
  FlaskConical,
  LogIn,
  RadioTower,
  RefreshCw,
  ShieldAlert,
  WifiOff,
} from 'lucide-react';
import { useLms } from '@/state';

export const ConnectionBanner: React.FC = () => {
  const {
    connectionStatus,
    connectionError,
    isDemoMode,
    reconnectAttempt,
    nextRetryAt,
    players,
    retryConnection,
    enableDemoMode,
    disableDemoMode,
  } = useLms();

  const [secondsUntilRetry, setSecondsUntilRetry] = useState<number>(0);

  useEffect(() => {
    if (!nextRetryAt) {
      setSecondsUntilRetry(0);
      return;
    }
    const update = () => {
      setSecondsUntilRetry(Math.max(0, Math.ceil((nextRetryAt - Date.now()) / 1000)));
    };
    update();
    const timer = setInterval(update, 500);
    return () => clearInterval(timer);
  }, [nextRetryAt]);

  if (isDemoMode) {
    return (
      <div className="hifi-glass-bay shrink-0 border-x-0 border-t-0 px-3 py-1.5 sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex min-w-0 items-center gap-2 text-slate-200">
            <FlaskConical
              className="h-3.5 w-3.5 shrink-0 text-[var(--hifi-lamp)]"
              aria-hidden="true"
            />
            <span className="hifi-engraved font-semibold tracking-wider text-[var(--hifi-lamp-bright,var(--hifi-lamp))]">
              AUDIOPHILE DEMO BENCH
            </span>
            <span className="hidden text-slate-300 sm:inline">
              Simulated 4-zone Hi-Res LMS rack — offline preview active
            </span>
          </div>
          <button
            type="button"
            onClick={disableDemoMode}
            className="hifi-btn hifi-btn-lamp min-h-[2rem] px-2.5 text-[11px] font-semibold tracking-wider uppercase"
          >
            <RadioTower className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Return to Live LMS</span>
          </button>
        </div>
      </div>
    );
  }

  if (connectionStatus === 'auth_error') {
    return (
      <div
        role="alert"
        className="hifi-glass-bay shrink-0 border-x-0 border-t-0 border-b-amber-400/70 px-3 py-2 sm:px-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 flex-1 items-start gap-2.5">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
            <div className="min-w-0 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="hifi-engraved font-bold tracking-wider text-amber-300">
                  HTTP AUTHENTICATION REQUIRED
                </span>
                <span className="hifi-badge hifi-mono px-1.5 py-0 text-[10px] text-amber-200">
                  AUTO-RETRY PAUSED
                </span>
              </div>
              <p className="mt-0.5 text-slate-200">
                {connectionError ?? 'Lyrion Music Server returned HTTP 401/403.'} Sign in to LMS
                in this browser, then reload or retry.
              </p>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <a
              href="/"
              className="hifi-btn hifi-btn-primary min-h-[2.1rem] px-3 text-xs font-semibold tracking-wider uppercase no-underline"
            >
              <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sign In / Reload</span>
            </a>
            <button
              type="button"
              onClick={() => void retryConnection()}
              className="hifi-btn min-h-[2.1rem] px-3 text-xs font-semibold tracking-wider uppercase"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Retry</span>
            </button>
            <button
              type="button"
              onClick={enableDemoMode}
              className="hifi-btn hifi-btn-lamp min-h-[2.1rem] px-3 text-xs font-semibold tracking-wider uppercase"
            >
              <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Demo Bench</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (connectionStatus === 'error' || connectionStatus === 'disconnected') {
    const looksLikeAuth = Boolean(
      connectionError && /\b(401|403|unauthor|auth|forbidden)\b/i.test(connectionError),
    );

    return (
      <div
        role="alert"
        className="hifi-glass-bay shrink-0 border-x-0 border-t-0 border-b-red-500/60 px-3 py-2 sm:px-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 flex-1 items-start gap-2.5">
            {looksLikeAuth ? (
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
            ) : (
              <WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-red-400" aria-hidden="true" />
            )}
            <div className="min-w-0 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="hifi-engraved font-bold tracking-wider text-red-300">
                  {looksLikeAuth
                    ? 'HTTP AUTHENTICATION REQUIRED'
                    : 'NO LYRION MUSIC SERVER SIGNAL'}
                </span>
                {reconnectAttempt > 0 && (
                  <span className="hifi-mono text-[11px] text-amber-300">
                    RETRY #{reconnectAttempt}
                    {secondsUntilRetry > 0 ? ` IN ${secondsUntilRetry}S` : ' NOW'}
                  </span>
                )}
              </div>
              <p className="mt-0.5 truncate text-slate-300">
                {connectionError ??
                  'Unable to reach same-origin /jsonrpc.js endpoint.'}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {looksLikeAuth && (
              <a
                href="/"
                className="hifi-btn hifi-btn-primary min-h-[2.1rem] px-3 text-xs font-semibold tracking-wider uppercase no-underline"
              >
                <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Sign In / Reload</span>
              </a>
            )}
            <button
              type="button"
              onClick={() => void retryConnection()}
              className="hifi-btn hifi-btn-primary min-h-[2.1rem] px-3 text-xs font-semibold tracking-wider uppercase"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Retry</span>
            </button>
            <button
              type="button"
              onClick={enableDemoMode}
              className="hifi-btn hifi-btn-lamp min-h-[2.1rem] px-3 text-xs font-semibold tracking-wider uppercase"
            >
              <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Launch Demo Bench</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (connectionStatus === 'connecting' && players.length === 0) {
    return (
      <div className="hifi-glass-bay shrink-0 border-x-0 border-t-0 px-3 py-1.5 sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-200">
          <div className="flex items-center gap-2">
            <RefreshCw
              className="h-3.5 w-3.5 shrink-0 animate-spin text-[var(--hifi-lamp)]"
              aria-hidden="true"
            />
            <span className="hifi-engraved tracking-wider">
              LOCKING SAME-ORIGIN LMS /JSONRPC.JS SIGNAL...
            </span>
          </div>
          <button
            type="button"
            onClick={enableDemoMode}
            className="hifi-btn hifi-btn-ghost min-h-[2rem] px-2.5 text-[11px] font-semibold tracking-wider text-slate-200 uppercase"
          >
            <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Demo Bench</span>
          </button>
        </div>
      </div>
    );
  }

  return null;
};
