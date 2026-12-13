import React, { useCallback, useEffect, useRef, useState } from 'react';
import { playProtectionRelayClick } from '../../lms/hifiAudio';
import type { ChassisFinish, LampColor } from '../../lms/types';

export interface WarmupOverlayProps {
  active: boolean;
  finish: ChassisFinish;
  lampColor: LampColor;
  relayAcoustics?: boolean;
  onComplete: () => void;
  onDisableFuture?: () => void;
}

const WARMUP_STAGES = [
  {
    code: 'STAGE 01 // POWER SUPPLY',
    label: 'TOROIDAL TRANSFORMER ENERGIZED · DIAL LAMPS WARMING',
    pct: 36,
  },
  {
    code: 'STAGE 02 // OUTPUT STAGE',
    label: 'CLASS AB BIAS STABILIZATION · ZERO DC OFFSET VERIFIED',
    pct: 74,
  },
  {
    code: 'STAGE 03 // PROTECTION RELAY',
    label: 'SPEAKER PROTECTION RELAY ENGAGED · READY FOR PLAYBACK',
    pct: 100,
  },
] as const;

export const WarmupOverlay: React.FC<WarmupOverlayProps> = ({
  active,
  finish,
  lampColor,
  relayAcoustics = false,
  onComplete,
  onDisableFuture,
}) => {
  const [stageIndex, setStageIndex] = useState(0);
  const completedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;
  const relayAcousticsRef = useRef(relayAcoustics);
  relayAcousticsRef.current = relayAcoustics;

  const finishWarmup = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    onCompleteRef.current();
  }, []);

  const handleDisableAndSkip = useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      onDisableFuture?.();
      finishWarmup();
    },
    [onDisableFuture, finishWarmup],
  );

  const handleSkipClick = useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      finishWarmup();
    },
    [finishWarmup],
  );

  useEffect(() => {
    if (!active) {
      completedRef.current = false;
      setStageIndex(0);
      return;
    }

    completedRef.current = false;
    setStageIndex(0);

    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const t1Ms = prefersReduced ? 220 : 720;
    const t2Ms = prefersReduced ? 480 : 1480;
    const doneMs = prefersReduced ? 820 : 2200;

    const timer1 = setTimeout(() => setStageIndex(1), t1Ms);
    const timer2 = setTimeout(() => {
      setStageIndex(2);
      if (relayAcousticsRef.current) {
        playProtectionRelayClick();
      }
    }, t2Ms);
    const timerDone = setTimeout(() => finishWarmup(), doneMs);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        finishWarmup();
      }
    };

    window.addEventListener('keydown', onKeyDown);

    return () => {
      clearTimeout(timer1);
      clearTimeout(timer2);
      clearTimeout(timerDone);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [active, finishWarmup]);

  if (!active) return null;

  const currentStage = WARMUP_STAGES[Math.min(stageIndex, WARMUP_STAGES.length - 1)];

  return (
    <div
      data-finish={finish}
      data-lamp={lampColor}
      role="status"
      aria-live="polite"
      aria-label="Receiver power-on warm-up sequence"
      onClick={finishWarmup}
      className="fixed inset-0 z-50 flex cursor-pointer items-center justify-center bg-[#06090E]/92 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="hifi-panel hifi-warmup-fade w-full max-w-lg cursor-default overflow-hidden p-5 sm:p-6"
      >
        {/* Top Receiver Identity Header */}
        <div className="mb-4 flex items-center justify-between gap-3 border-b border-[var(--hifi-border)] pb-3">
          <div>
            <p className="hifi-engraved text-xs tracking-[0.2em] text-[var(--hifi-text-muted)]">
              SILVERFACE MODEL SF-79
            </p>
            <h2 className="hifi-engraved mt-0.5 text-xl tracking-[0.12em] text-[var(--hifi-text)]">
              RECEIVER POWER-ON SEQUENCE
            </h2>
          </div>

          <div className="flex items-center gap-2" aria-hidden="true">
            <span className="hifi-jewel" data-color="lamp" data-lit="true" />
            <span
              className="hifi-jewel"
              data-color={stageIndex >= 1 ? 'amber' : 'off'}
              data-lit={stageIndex >= 1 ? 'true' : 'false'}
            />
            <span
              className="hifi-jewel"
              data-color={stageIndex >= 2 ? 'stereo' : 'off'}
              data-lit={stageIndex >= 2 ? 'true' : 'false'}
            />
          </div>
        </div>

        {/* Backlit Instrument Warmup Readout */}
        <div className="hifi-glass-bay mb-4 p-4">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="hifi-mono text-xs font-semibold tracking-wider text-[var(--hifi-lamp-bright)]">
              {currentStage.code}
            </span>
            <span className="hifi-mono text-xs text-[var(--hifi-glass-muted)]">
              {currentStage.pct}%
            </span>
          </div>

          <p className="hifi-engraved mb-3 text-sm tracking-[0.1em] text-[var(--hifi-glass-text)]">
            {currentStage.label}
          </p>

          {/* Smooth Illuminated Lamp Bar (zero flicker) */}
          <div className="h-2.5 w-full overflow-hidden rounded-full border border-[var(--hifi-glass-border)] bg-[#04080D]">
            <div
              className="h-full rounded-full transition-[width] duration-500 ease-out"
              style={{
                width: `${currentStage.pct}%`,
                background: 'linear-gradient(90deg, var(--hifi-lamp), var(--hifi-lamp-bright))',
                boxShadow: '0 0 12px var(--hifi-lamp-glow-strong)',
              }}
            />
          </div>

          {/* Relay Checklist Row */}
          <div className="mt-3 grid grid-cols-3 gap-2 text-center">
            {['LAMPS', 'BIAS', 'RELAY'].map((stepName, idx) => {
              const lit = stageIndex >= idx;
              return (
                <div
                  key={stepName}
                  className="rounded border border-[var(--hifi-glass-border)] bg-[#060C14] px-2 py-1"
                >
                  <span
                    className="hifi-mono text-[10px] font-semibold tracking-widest"
                    style={{
                      color: lit
                        ? idx === 2
                          ? '#6EF2A6'
                          : 'var(--hifi-lamp-bright)'
                        : '#7B90A6',
                    }}
                  >
                    {lit ? '● ' : '○ '}
                    {stepName}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Instant Skip & Disable Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="hifi-mono text-[11px] text-[var(--hifi-text-muted)]">
            PRESS SPACE / ENTER / ESC TO BYPASS
          </span>

          <div className="flex flex-wrap items-center gap-2">
            {onDisableFuture && (
              <button
                type="button"
                onClick={handleDisableAndSkip}
                className="hifi-btn hifi-btn-ghost text-xs"
              >
                DISABLE ON LAUNCH
              </button>
            )}
            <button
              type="button"
              onClick={handleSkipClick}
              className="hifi-btn hifi-btn-lamp text-xs"
            >
              SKIP
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default WarmupOverlay;
