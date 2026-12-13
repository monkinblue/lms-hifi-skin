import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AlbumSleeve, TuningDialSeekBar } from '@/components/hifi';
import { useCoalescedVolumeCommit, useLms } from '@/state';

export interface HiFiTransportBarProps {
  onScrubChange?: (isScrubbing: boolean, previewSeconds: number) => void;
}

export const HiFiTransportBar: React.FC<HiFiTransportBarProps> = ({ onScrubChange }) => {
  const {
    status,
    activePlayer,
    activeGroup,
    preferences,
    playbackControl,
    seek,
    setVolume,
    setMute,
    setGroupMasterVolume,
    setGroupMute,
    cycleShuffle,
    cycleRepeat,
  } = useLms();

  const track = status?.currentTrack ?? null;
  const duration = status?.duration ?? track?.duration ?? 0;
  const mode = status?.mode ?? 'stop';
  const shuffle = status?.shuffle ?? 0;
  const repeat = status?.repeat ?? 0;

  const isGroup = Boolean(activeGroup && activeGroup.isGroup);
  const memberSignature = activeGroup
    ? activeGroup.members.map((m) => `${m.id}:${m.muted ? 1 : 0}`).join('|')
    : '';

  // Proportional group master attenuator state + 85ms trailing-edge coalesced throttle
  const baseVolumesRef = useRef<Record<string, number> | null>(null);
  const [draggingGroupVol, setDraggingGroupVol] = useState<number | null>(null);
  const [draggingSoloVol, setDraggingSoloVol] = useState<number | null>(null);
  const isDragging = draggingGroupVol !== null || draggingSoloVol !== null;

  const groupThrottle = useCoalescedVolumeCommit<{
    baseVolumes: Record<string, number>;
    target: number;
  }>(({ baseVolumes, target }) => setGroupMasterVolume(baseVolumes, target));

  const soloThrottle = useCoalescedVolumeCommit<number>((target) => setVolume(target));

  useEffect(() => {
    baseVolumesRef.current = null;
    setDraggingGroupVol(null);
    groupThrottle.cancel();
  }, [memberSignature, groupThrottle.cancel]);

  const effectiveVolume = isGroup
    ? (draggingGroupVol ?? activeGroup?.averageVolume ?? 0)
    : (draggingSoloVol ?? status?.volume ?? activePlayer?.volume ?? 0);

  const effectiveMuted = isGroup
    ? Boolean(activeGroup?.allMuted)
    : Boolean(status?.muted ?? activePlayer?.muted);

  const captureGroupSnapshot = useCallback(() => {
    if (!activeGroup || !activeGroup.isGroup) return;
    if (!baseVolumesRef.current) {
      // Exclude muted members when at least one member is unmuted so nudging UP never slashes or unmutes them
      const unmuted = activeGroup.members.filter((m) => !m.muted);
      const pool = unmuted.length > 0 ? unmuted : activeGroup.members;
      const snap: Record<string, number> = {};
      for (const m of pool) {
        snap[m.id] = m.volume;
      }
      baseVolumesRef.current = snap;
    }
  }, [activeGroup]);

  const handleVolumeChange = (nextVal: number) => {
    const clamped = Math.max(0, Math.min(100, Math.round(nextVal)));
    if (isGroup && activeGroup) {
      captureGroupSnapshot();
      setDraggingGroupVol(clamped);
      if (baseVolumesRef.current) {
        groupThrottle.schedule({ baseVolumes: baseVolumesRef.current, target: clamped });
      }
    } else {
      setDraggingSoloVol(clamped);
      soloThrottle.schedule(clamped);
    }
  };

  const handleVolumeRelease = useCallback(() => {
    groupThrottle.flush();
    soloThrottle.flush();
    baseVolumesRef.current = null;
    setDraggingGroupVol(null);
    setDraggingSoloVol(null);
  }, [groupThrottle, soloThrottle]);

  // Global window pointerup/pointercancel so dragging off the fader still flushes & resets cleanly
  useEffect(() => {
    if (!isDragging || typeof window === 'undefined') return;
    const onWindowRelease = () => handleVolumeRelease();
    window.addEventListener('pointerup', onWindowRelease);
    window.addEventListener('pointercancel', onWindowRelease);
    return () => {
      window.removeEventListener('pointerup', onWindowRelease);
      window.removeEventListener('pointercancel', onWindowRelease);
    };
  }, [isDragging, handleVolumeRelease]);

  const handleMuteClick = () => {
    if (isGroup && activeGroup) {
      const ids = activeGroup.members.map((m) => m.id);
      void setGroupMute(ids, !activeGroup.allMuted);
    } else {
      void setMute('toggle');
    }
  };

  const shuffleLabel =
    shuffle === 1 ? 'Shuffle: Songs' : shuffle === 2 ? 'Shuffle: Albums' : 'Shuffle: Off';
  const repeatLabel =
    repeat === 1 ? 'Repeat: Track' : repeat === 2 ? 'Repeat: Queue' : 'Repeat: Off';

  const hasPlayer = Boolean(activePlayer);
  const displayVol = effectiveMuted ? 0 : effectiveVolume;
  const telemetry = track?.telemetry;

  return (
    <footer className="hifi-panel hifi-safe-bottom shrink-0 rounded-none border-x-0 border-b-0 px-3 py-2 sm:px-5 sm:py-2.5">
      <div className="flex flex-col gap-2">
        {/* Top Row: Compact Now Playing + Transport Pushbuttons + Master Gain Fader */}
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          {/* Track Sleeve & Metadata */}
          <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:max-w-[20rem] lg:max-w-[24rem]">
            <AlbumSleeve
              src={track?.artworkUrl}
              alt={track ? `${track.title} — ${track.artist}` : 'Standby'}
              className="h-10 w-10 shrink-0 sm:h-11 sm:w-11"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <p className="truncate text-xs font-semibold text-[var(--hifi-text)] sm:text-sm">
                  {track?.title ?? (hasPlayer ? 'Deck Standby' : 'No Zone Connected')}
                </p>
                {telemetry && (telemetry.isHiRes || telemetry.isLossless) && (
                  <span className="hifi-badge hifi-badge-lamp hidden shrink-0 px-1.5 py-0.5 text-[9px] font-bold tracking-wider uppercase sm:inline-flex">
                    {telemetry.isHiRes ? 'HI-RES' : telemetry.codec}
                  </span>
                )}
              </div>
              <p className="truncate text-[11px] text-[var(--hifi-text-muted)]">
                {track
                  ? `${track.artist}${track.album ? ` · ${track.album}` : ''}`
                  : activePlayer
                    ? `${activePlayer.name} · Ready`
                    : 'Connect LMS or launch Demo Bench'}
              </p>
            </div>
          </div>

          {/* Mechanical Latching Transport Pushbuttons */}
          <div
            className="flex shrink-0 items-center gap-1 sm:gap-1.5"
            role="group"
            aria-label="Deck Transport Controls"
          >
            <button
              type="button"
              onClick={() => void cycleShuffle()}
              disabled={!hasPlayer}
              aria-pressed={shuffle !== 0}
              aria-label={shuffleLabel}
              title={shuffleLabel}
              className="hifi-btn hifi-btn-latch min-h-[2.3rem] min-w-[2.3rem] px-2"
            >
              <Shuffle className="h-3.5 w-3.5" aria-hidden="true" />
              {shuffle === 2 && (
                <span className="hifi-mono text-[9px] font-bold">ALB</span>
              )}
            </button>

            <button
              type="button"
              onClick={() => void playbackControl('prev')}
              disabled={!hasPlayer}
              aria-label="Previous Track"
              title="Previous Track"
              className="hifi-btn min-h-[2.3rem] min-w-[2.3rem] px-2"
            >
              <SkipBack className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => void playbackControl('toggle')}
              disabled={!hasPlayer}
              aria-label={mode === 'play' ? 'Pause Playback' : 'Start Playback'}
              title={mode === 'play' ? 'Pause (Space)' : 'Play (Space)'}
              className={
                mode === 'play'
                  ? 'hifi-btn hifi-btn-lamp min-h-[2.45rem] min-w-[3rem] px-3'
                  : 'hifi-btn hifi-btn-primary min-h-[2.45rem] min-w-[3rem] px-3'
              }
            >
              {mode === 'play' ? (
                <Pause className="h-4 w-4 fill-current" aria-hidden="true" />
              ) : (
                <Play className="h-4 w-4 fill-current" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={() => void playbackControl('stop')}
              disabled={!hasPlayer}
              aria-label="Stop Playback"
              title="Stop"
              className="hifi-btn min-h-[2.3rem] min-w-[2.3rem] px-2"
            >
              <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => void playbackControl('next')}
              disabled={!hasPlayer}
              aria-label="Next Track"
              title="Next Track"
              className="hifi-btn min-h-[2.3rem] min-w-[2.3rem] px-2"
            >
              <SkipForward className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => void cycleRepeat()}
              disabled={!hasPlayer}
              aria-pressed={repeat !== 0}
              aria-label={repeatLabel}
              title={repeatLabel}
              className="hifi-btn hifi-btn-latch min-h-[2.3rem] min-w-[2.3rem] px-2"
            >
              {repeat === 1 ? (
                <Repeat1 className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Repeat className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
          </div>

          {/* Master Volume / Proportional Group Gain Fader */}
          <div className="flex w-full items-center gap-2 sm:w-auto sm:min-w-[13.5rem] lg:min-w-[15.5rem]">
            <button
              type="button"
              onClick={handleMuteClick}
              disabled={!hasPlayer}
              aria-pressed={effectiveMuted}
              aria-label={
                isGroup
                  ? effectiveMuted
                    ? 'Unmute synced group'
                    : 'Mute synced group'
                  : effectiveMuted
                    ? 'Unmute zone'
                    : 'Mute zone (M)'
              }
              title={isGroup ? 'Toggle Group Mute (M)' : 'Toggle Mute (M)'}
              className={
                effectiveMuted
                  ? 'hifi-btn hifi-btn-danger min-h-[2.3rem] min-w-[2.3rem] px-2'
                  : 'hifi-btn min-h-[2.3rem] min-w-[2.3rem] px-2'
              }
            >
              {effectiveMuted ? (
                <VolumeX className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Volume2 className="h-4 w-4" aria-hidden="true" />
              )}
            </button>

            <div className="flex min-w-0 flex-1 flex-col">
              <div className="flex items-center justify-between gap-2 text-[10px]">
                <label
                  htmlFor="hifi-master-volume-fader"
                  className="hifi-engraved font-semibold tracking-wider text-[var(--hifi-text-muted)] uppercase"
                >
                  {isGroup ? 'GRP GAIN' : 'VOL'}
                </label>
                <span className="hifi-mono font-semibold text-[var(--hifi-text)]">
                  {effectiveMuted ? 'MUTE' : `${effectiveVolume}%`}
                </span>
              </div>
              <input
                id="hifi-master-volume-fader"
                type="range"
                min={0}
                max={100}
                step={1}
                disabled={!hasPlayer}
                value={displayVol}
                aria-label={isGroup ? 'Group Master Gain' : 'Zone Master Volume'}
                aria-valuetext={
                  effectiveMuted
                    ? 'Muted'
                    : `${effectiveVolume} percent${isGroup ? ' across synced zones' : ''}`
                }
                onPointerDown={captureGroupSnapshot}
                onFocus={captureGroupSnapshot}
                onChange={(e) => handleVolumeChange(Number(e.target.value))}
                onPointerUp={handleVolumeRelease}
                onPointerCancel={handleVolumeRelease}
                onBlur={handleVolumeRelease}
                className={isGroup ? 'hifi-fader-lamp w-full' : 'hifi-fader w-full'}
                style={{ '--slider-progress': `${displayVol}%` } as React.CSSProperties}
              />
            </div>
          </div>
        </div>

        {/* Bottom Row: Illuminated Receiver Tuning Dial Seek Bar (subscribes directly to PlaybackClockContext) */}
        <TuningDialSeekBar
          duration={duration}
          disabled={!hasPlayer || !track || duration <= 0}
          lampColor={preferences.lampColor}
          onSeekCommit={(seconds) => void seek(seconds)}
          onScrubChange={onScrubChange}
        />
      </div>
    </footer>
  );
};
