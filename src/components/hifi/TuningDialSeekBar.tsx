import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  computeSeekProgress,
  formatDuration,
  formatRemainingTime,
} from '../../lms/seekInterpolation';
import type { LampColor } from '../../lms/types';

export interface TuningDialSeekBarProps {
  elapsedTime: number;
  duration: number;
  disabled?: boolean;
  lampColor: LampColor;
  onSeekCommit: (seconds: number) => void;
  onScrubChange?: (isScrubbing: boolean, previewSeconds: number) => void;
  className?: string;
}

const DIAL_GRADUATIONS = Array.from({ length: 41 }, (_, idx) => ({
  idx,
  pct: (idx / 40) * 100,
  major: idx % 8 === 0,
  medium: idx % 4 === 0 && idx % 8 !== 0,
}));

const SCALE_NUMERALS = ['00', '20', '40', '60', '80', '100'];

export const TuningDialSeekBar: React.FC<TuningDialSeekBarProps> = ({
  elapsedTime,
  duration,
  disabled = false,
  lampColor,
  onSeekCommit,
  onScrubChange,
  className = '',
}) => {
  const safeDuration = Number.isFinite(duration) && duration > 0 ? duration : 0;
  const isStandby = disabled && safeDuration <= 0;
  const isLive = !disabled && safeDuration <= 0;
  const isInteractive = !disabled && !isLive;

  const [isScrubbing, setIsScrubbing] = useState(false);
  const [scrubValue, setScrubValue] = useState(0);

  const isScrubbingRef = useRef(false);
  const scrubDirtyRef = useRef(false);
  const scrubValueRef = useRef(0);

  // If track becomes disabled or switches to live stream while scrubbing, abort scrub cleanly
  useEffect(() => {
    if (!isInteractive && isScrubbingRef.current) {
      isScrubbingRef.current = false;
      scrubDirtyRef.current = false;
      setIsScrubbing(false);
      onScrubChange?.(false, elapsedTime);
    }
  }, [isInteractive, elapsedTime, onScrubChange]);

  const displayElapsed = isScrubbing
    ? scrubValue
    : Math.max(0, Number.isFinite(elapsedTime) ? elapsedTime : 0);

  const progressPct = isStandby
    ? 0
    : isLive
      ? 100
      : computeSeekProgress(displayElapsed, safeDuration);

  const formattedElapsed = isStandby ? '--:--' : formatDuration(displayElapsed);
  const formattedRemaining = isStandby
    ? '--:--'
    : formatRemainingTime(displayElapsed, safeDuration);
  const formattedTotal = isStandby
    ? '--:--'
    : isLive
      ? 'LIVE'
      : formatDuration(safeDuration);

  const ariaValueText = useMemo(() => {
    if (isStandby) {
      return 'Receiver standby, no active signal';
    }
    if (isLive) {
      return `Live stream, ${formattedElapsed} elapsed`;
    }
    return `${formattedElapsed} of ${formattedTotal}`;
  }, [isStandby, isLive, formattedElapsed, formattedTotal]);

  const handlePointerStart = useCallback(() => {
    if (!isInteractive) return;
    isScrubbingRef.current = true;
    scrubDirtyRef.current = false;
    const clamped = Math.min(safeDuration, Math.max(0, elapsedTime));
    scrubValueRef.current = clamped;
    setScrubValue(clamped);
    setIsScrubbing(true);
    onScrubChange?.(true, clamped);
  }, [isInteractive, safeDuration, elapsedTime, onScrubChange]);

  const commitScrub = useCallback(() => {
    if (!isScrubbingRef.current) return;
    const wasDirty = scrubDirtyRef.current;
    isScrubbingRef.current = false;
    scrubDirtyRef.current = false;
    setIsScrubbing(false);
    const target = Math.min(safeDuration, Math.max(0, scrubValueRef.current));
    onScrubChange?.(false, target);
    if (wasDirty) {
      onSeekCommit(target);
    }
  }, [safeDuration, onScrubChange, onSeekCommit]);

  const handleChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      if (!isInteractive) return;
      const nextVal = Math.min(safeDuration, Math.max(0, Number(e.target.value) || 0));
      scrubValueRef.current = nextVal;
      setScrubValue(nextVal);
      if (isScrubbingRef.current) {
        scrubDirtyRef.current = true;
        onScrubChange?.(true, nextVal);
      } else {
        // Keyboard arrow / Home / End / assistive technology step commits immediately
        onScrubChange?.(false, nextVal);
        onSeekCommit(nextVal);
      }
    },
    [isInteractive, safeDuration, onScrubChange, onSeekCommit],
  );

  const lampAccent = lampColor === 'amber' ? '#FFA834' : '#38C6FF';
  const lampBright = lampColor === 'amber' ? '#FFD98E' : '#90E4FF';
  const lampGlow =
    lampColor === 'amber' ? 'rgba(255, 168, 52, 0.42)' : 'rgba(56, 198, 255, 0.42)';

  return (
    <div
      className={`hifi-glass-bay select-none px-3 py-1.5 ${className}`}
      data-lamp={lampColor}
    >
      {/* Top Timecode & Linear Scale Numerals */}
      <div className="mb-0.5 flex items-center justify-between gap-2 text-[11px]">
        <span
          className="hifi-mono font-semibold tracking-wider"
          style={{ color: isStandby ? '#8DA3B8' : lampBright }}
        >
          {formattedElapsed}
        </span>

        <div
          aria-hidden="true"
          className="hidden flex-1 items-center justify-between px-4 sm:flex"
        >
          {isStandby ? (
            <span className="hifi-engraved mx-auto text-[10px] tracking-[0.2em] text-[#9DB1C5]">
              STANDBY // NO SIGNAL
            </span>
          ) : isLive ? (
            <span className="hifi-engraved mx-auto text-[10px] tracking-[0.2em] text-[#6EF2A6]">
              FM STEREO // LIVE TUNER LOCK
            </span>
          ) : (
            SCALE_NUMERALS.map((mark) => (
              <span
                key={mark}
                className="hifi-mono text-[9px] tracking-widest text-[#8DA3B8]"
              >
                {mark}
              </span>
            ))
          )}
        </div>

        <span className="hifi-mono font-medium tracking-wider text-[#B6C8DA]">
          {formattedRemaining}
        </span>
      </div>

      {/* Illuminated Tuning Glass Track + Orange-Red Indicator Needle + Native Range Input */}
      <div className="relative flex min-h-[2.75rem] items-center">
        {/* Recessed Dial Scale Visuals */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-1/2 h-6 -translate-y-1/2 overflow-hidden rounded-[3px] border border-[#243647] bg-[#04090F]"
          style={{
            boxShadow: `inset 0 2px 6px rgba(0, 0, 0, 0.85), 0 0 12px ${lampGlow}`,
          }}
        >
          {/* Ambient backlit edge illumination */}
          <div
            className="absolute inset-0 opacity-25"
            style={{
              background: `linear-gradient(180deg, ${lampAccent} 0%, transparent 72%)`,
            }}
          />

          {/* Illuminated horizontal tuning track filament */}
          <div
            className="absolute top-1/2 left-0 h-[3px] -translate-y-1/2 rounded-r-full transition-[width] duration-75"
            style={{
              width: `${progressPct}%`,
              background: `linear-gradient(90deg, ${lampAccent}, ${lampBright})`,
              boxShadow: `0 0 8px ${lampAccent}`,
            }}
          />

          {/* Etched scale graduation ticks */}
          {DIAL_GRADUATIONS.map((tick) => (
            <span
              key={tick.idx}
              className="absolute bottom-0 w-px"
              style={{
                left: `${tick.pct}%`,
                height: tick.major ? '56%' : tick.medium ? '38%' : '22%',
                backgroundColor: tick.major
                  ? 'rgba(226, 240, 252, 0.65)'
                  : 'rgba(157, 177, 197, 0.34)',
              }}
            />
          ))}

          {/* Glowing Incandescent Orange-Red Vertical Tuning Indicator Needle */}
          {!isLive && !isStandby && (
            <div
              className="absolute top-0 bottom-0 w-[3px] -translate-x-1/2 rounded-full"
              style={{
                left: `${progressPct}%`,
                background:
                  'linear-gradient(180deg, #FFD4B8 0%, #FF572E 45%, #E62E14 100%)',
                boxShadow:
                  '0 0 8px rgba(255, 87, 46, 0.95), 0 0 16px rgba(255, 87, 46, 0.55)',
              }}
            />
          )}
        </div>

        {/* Native Accessible Range Input (>= 2.5rem block-size hit target) */}
        <input
          type="range"
          min={0}
          max={isStandby || isLive ? 1 : Math.max(1, Math.round(safeDuration))}
          step={1}
          value={
            isStandby
              ? 0
              : isLive
                ? 1
                : Math.min(Math.round(safeDuration), Math.round(displayElapsed))
          }
          disabled={!isInteractive}
          aria-label="Track playback position"
          aria-valuetext={ariaValueText}
          onPointerDown={handlePointerStart}
          onPointerUp={commitScrub}
          onPointerCancel={commitScrub}
          onBlur={commitScrub}
          onChange={handleChange}
          className="hifi-dial-range relative z-[2]"
        />
      </div>
    </div>
  );
};

export default TuningDialSeekBar;
