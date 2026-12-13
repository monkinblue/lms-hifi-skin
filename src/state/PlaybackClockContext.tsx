import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';

export interface PlaybackClockValue {
  elapsedTime: number;
  getElapsedTime: () => number;
}

const PlaybackClockElapsedContext = createContext<number>(0);
const PlaybackClockGetterContext = createContext<() => number>(() => 0);

export interface PlaybackClockProviderProps {
  elapsedTime: number;
  getElapsedTime: () => number;
  children: React.ReactNode;
}

/**
 * Isolated 4 Hz playback clock provider so `LmsContext` never re-renders the whole
 * component tree on every 250ms seek interpolation tick.
 */
export const PlaybackClockProvider: React.FC<PlaybackClockProviderProps> = ({
  elapsedTime,
  getElapsedTime,
  children,
}) => (
  <PlaybackClockGetterContext.Provider value={getElapsedTime}>
    <PlaybackClockElapsedContext.Provider value={elapsedTime}>
      {children}
    </PlaybackClockElapsedContext.Provider>
  </PlaybackClockGetterContext.Provider>
);

/**
 * Subscribes a component to the 4 Hz interpolated playback elapsed time.
 * Only call this in time-consuming leaf components (seek bar, timecode, turntable, screensaver).
 */
export function usePlaybackClock(): PlaybackClockValue {
  const elapsedTime = useContext(PlaybackClockElapsedContext);
  const getElapsedTime = useContext(PlaybackClockGetterContext);
  return useMemo(
    () => ({ elapsedTime, getElapsedTime }),
    [elapsedTime, getElapsedTime],
  );
}

/**
 * Returns a referentially stable getter for the live elapsed playback time without
 * subscribing the caller to 4 Hz React re-renders (ideal for key handlers & rAF canvas loops).
 */
export function usePlaybackClockGetter(): () => number {
  return useContext(PlaybackClockGetterContext);
}

/**
 * Shared 1 Hz live sleep timer countdown hook derived from an LMS `will_sleep_in` snapshot.
 * Runs zero intervals when sleep timer is inactive (`sleepRemainingSec <= 0`).
 */
export function useSleepCountdown(
  sleepRemainingSec: number,
  snapshotUpdatedAt?: number,
): number {
  const computeRemaining = (): number => {
    if (!Number.isFinite(sleepRemainingSec) || sleepRemainingSec <= 0) {
      return 0;
    }
    const anchor = snapshotUpdatedAt && snapshotUpdatedAt > 0 ? snapshotUpdatedAt : Date.now();
    const elapsedSec = Math.max(0, (Date.now() - anchor) / 1000);
    return Math.max(0, Math.round(sleepRemainingSec - elapsedSec));
  };

  const [remaining, setRemaining] = useState<number>(computeRemaining);

  useEffect(() => {
    if (!Number.isFinite(sleepRemainingSec) || sleepRemainingSec <= 0) {
      setRemaining(0);
      return;
    }

    const update = () => {
      const anchor = snapshotUpdatedAt && snapshotUpdatedAt > 0 ? snapshotUpdatedAt : Date.now();
      const elapsedSec = Math.max(0, (Date.now() - anchor) / 1000);
      const next = Math.max(0, Math.round(sleepRemainingSec - elapsedSec));
      setRemaining(next);
    };

    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [sleepRemainingSec, snapshotUpdatedAt]);

  return remaining;
}
