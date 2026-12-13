import { useCallback, useEffect, useRef } from 'react';

export const VOLUME_THROTTLE_MS = 85;

/**
 * Trailing-edge coalesced throttle for continuous volume/fader drags (85ms window).
 * Prevents 200+ POST JSON-RPC floods while dragging range faders, while guaranteeing
 * the final release value is always flushed immediately on pointerup/pointercancel/blur.
 */
export function useCoalescedVolumeCommit<T>(
  onCommit: (payload: T) => void | Promise<void>,
  delayMs = VOLUME_THROTTLE_MS,
) {
  const onCommitRef = useRef(onCommit);
  onCommitRef.current = onCommit;

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingRef = useRef<{ hasValue: boolean; value: T | undefined }>({
    hasValue: false,
    value: undefined,
  });

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const flush = useCallback(() => {
    clearTimer();
    if (!pendingRef.current.hasValue) return;
    const latest = pendingRef.current.value as T;
    pendingRef.current.hasValue = false;
    pendingRef.current.value = undefined;
    void onCommitRef.current(latest);
  }, [clearTimer]);

  const schedule = useCallback(
    (value: T) => {
      pendingRef.current.hasValue = true;
      pendingRef.current.value = value;
      if (timerRef.current === null) {
        timerRef.current = setTimeout(() => {
          timerRef.current = null;
          if (!pendingRef.current.hasValue) return;
          const latest = pendingRef.current.value as T;
          pendingRef.current.hasValue = false;
          pendingRef.current.value = undefined;
          void onCommitRef.current(latest);
        }, delayMs);
      }
    },
    [delayMs],
  );

  const cancel = useCallback(() => {
    clearTimer();
    pendingRef.current.hasValue = false;
    pendingRef.current.value = undefined;
  }, [clearTimer]);

  useEffect(() => {
    return () => {
      clearTimer();
    };
  }, [clearTimer]);

  return { schedule, flush, cancel };
}
