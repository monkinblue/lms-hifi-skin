import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Lock,
  Moon,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Unlock,
  Volume1,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  computeSeekProgress,
  formatDuration,
  formatRemainingTime,
  formatSleepCountdown,
} from '../../lms/seekInterpolation';
import { useLms } from '../../state/LmsContext';
import { usePlaybackClock, useSleepCountdown } from '../../state/PlaybackClockContext';
import { AlbumSleeve } from './AlbumSleeve';
import { TurntableDeck } from './TurntableDeck';
import { VuMeterBank } from './VuMeterBank';

export interface HiFiScreensaverProps {
  active: boolean;
  onDismiss: (immediate?: boolean) => void;
}

const MOUNT_GRACE_MS = 450;
const CONTROLS_AUTO_HIDE_MS = 6500;

function formatClock(date: Date): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

export const HiFiScreensaver: React.FC<HiFiScreensaverProps> = ({
  active,
  onDismiss,
}) => {
  const {
    status,
    activePlayer,
    players,
    activeGroup,
    preferences,
    updatePreferences,
    selectPlayer,
    playbackControl,
    adjustVolume,
    setMute,
    setGroupMute,
  } = useLms();
  const { elapsedTime } = usePlaybackClock();
  const sleepRemaining = useSleepCountdown(
    status?.sleepRemainingSec ?? 0,
    status?.updatedAt,
  );

  const [clockText, setClockText] = useState<string>(() => formatClock(new Date()));
  const [rackLocked, setRackLocked] = useState<boolean>(false);
  const [controlsVisible, setControlsVisible] = useState<boolean>(false);

  const mountedAtRef = useRef<number>(0);
  const hideControlsTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rackLockedRef = useRef<boolean>(rackLocked);
  rackLockedRef.current = rackLocked;

  const scheduleControlsAutoHide = useCallback(() => {
    if (hideControlsTimerRef.current !== null) {
      clearTimeout(hideControlsTimerRef.current);
      hideControlsTimerRef.current = null;
    }
    hideControlsTimerRef.current = setTimeout(() => {
      hideControlsTimerRef.current = null;
      setControlsVisible(false);
    }, CONTROLS_AUTO_HIDE_MS);
  }, []);

  const revealControls = useCallback(() => {
    setControlsVisible(true);
    scheduleControlsAutoHide();
  }, [scheduleControlsAutoHide]);

  // Live 1Hz rack clock while screensaver is displayed
  useEffect(() => {
    if (!active) {
      setControlsVisible(false);
      if (hideControlsTimerRef.current !== null) {
        clearTimeout(hideControlsTimerRef.current);
        hideControlsTimerRef.current = null;
      }
      return;
    }
    mountedAtRef.current = Date.now();
    setClockText(formatClock(new Date()));
    const interval = setInterval(() => {
      setClockText(formatClock(new Date()));
    }, 1000);
    return () => {
      clearInterval(interval);
      if (hideControlsTimerRef.current !== null) {
        clearTimeout(hideControlsTimerRef.current);
        hideControlsTimerRef.current = null;
      }
    };
  }, [active]);

  // Clean keyboard handling: Escape always exits immediately with preventDefault; Space toggles playback
  useEffect(() => {
    if (!active) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onDismiss(true);
        return;
      }
      if (Date.now() - mountedAtRef.current < MOUNT_GRACE_MS) return;

      if (e.key === ' ' || e.code === 'Space') {
        if (e.repeat) return;
        e.preventDefault();
        e.stopPropagation();
        revealControls();
        void playbackControl('toggle');
        return;
      }

      if (!rackLockedRef.current) {
        onDismiss(false);
      } else {
        revealControls();
      }
    };

    window.addEventListener('keydown', handleKeyDown, { capture: true });
    return () => {
      window.removeEventListener('keydown', handleKeyDown, { capture: true });
    };
  }, [active, onDismiss, playbackControl, revealControls]);

  const upNextTrack = useMemo(() => {
    if (!status || status.queue.length === 0) return null;
    const curIdx = status.playlistCurIndex;
    const baseStart = status.queueWindowStart;
    return (
      status.queue.find((item, idx) => (item.playlistIndex ?? baseStart + idx) === curIdx + 1) ??
      null
    );
  }, [status]);

  if (!active) return null;

  const track = status?.currentTrack ?? null;
  const mode = status?.mode ?? 'stop';
  const duration = status?.duration ?? track?.duration ?? 0;
  const volume = status?.volume ?? activePlayer?.volume ?? 0;
  const muted = status?.muted ?? activePlayer?.muted ?? false;
  const isLive = duration <= 0 && Boolean(track?.remote || status?.isRemote);
  const progressPct = isLive ? 100 : computeSeekProgress(elapsedTime, duration);
  const isHiRes = Boolean(track?.telemetry.isHiRes);
  const isGroup = Boolean(activeGroup?.isGroup);
  const effectiveMuted = isGroup ? Boolean(activeGroup?.allMuted) : muted;

  const lampColor = preferences.lampColor;
  const lampAccent = lampColor === 'amber' ? '#FFA834' : '#38C6FF';
  const lampBright = lampColor === 'amber' ? '#FFD98E' : '#90E4FF';
  const lampAmbient =
    lampColor === 'amber' ? 'rgba(255, 168, 52, 0.14)' : 'rgba(56, 198, 255, 0.14)';

  const codecLabel = track?.telemetry.codec ?? '---';
  const resolutionLabel =
    track?.telemetry.bitDepthLabel && track.telemetry.bitDepthLabel !== '---'
      ? `${track.telemetry.bitDepthLabel} / ${track.telemetry.sampleRateLabel}`
      : track?.telemetry.sampleRateLabel ?? '---';
  const bitrateLabel = track?.telemetry.bitrateLabel ?? '---';
  const gainLabel = muted ? 'MUTED' : `${Math.round(volume)}%`;
  const hiResBadge = isHiRes
    ? 'HI-RES'
    : track?.telemetry.isLossless
      ? codecLabel
      : undefined;

  const syncedMemberIds = new Set(
    (activeGroup?.members ?? []).map((m) => m.id.toLowerCase()),
  );

  const handleStageTap = () => {
    if (Date.now() - mountedAtRef.current < MOUNT_GRACE_MS) return;
    if (controlsVisible) {
      setControlsVisible(false);
    } else {
      revealControls();
    }
  };

  const handleMuteToggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    revealControls();
    if (isGroup && activeGroup) {
      void setGroupMute(
        activeGroup.members.map((m) => m.id),
        !activeGroup.allMuted,
      );
    } else {
      void setMute('toggle');
    }
  };

  return (
    <div
      data-finish="blackglass"
      data-lamp={lampColor}
      data-motion={preferences.motionEffects ? 'on' : 'off'}
      role="region"
      aria-label="Ambient dual-VU audiophile rack display"
      onClick={handleStageTap}
      className="fixed inset-0 z-50 flex h-[100dvh] w-full flex-col overflow-hidden bg-[#04070B] text-[#EFF5FB] select-none"
      style={{
        backgroundImage: `radial-gradient(ellipse at 50% 8%, ${lampAmbient} 0%, #05090F 54%, #020407 100%)`,
      }}
    >
      {/* Top Rack Display Header */}
      <header
        onClick={(e) => e.stopPropagation()}
        className="hifi-safe-top flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#1D2B3B] bg-[#060B11]/90 px-4 py-2.5 sm:px-6"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            className="hifi-jewel"
            data-color={mode === 'play' ? 'stereo' : 'lamp'}
            data-lit="true"
          />
          <span className="hifi-engraved truncate text-sm tracking-[0.2em] text-[#F0F6FC]">
            SILVERFACE SF-79 // DUAL-VU RACK DISPLAY
          </span>
          {activePlayer && (
            <span className="hifi-badge-lamp hidden sm:inline-flex">
              {activePlayer.name}
            </span>
          )}
          {sleepRemaining > 0 && (
            <span className="hifi-badge hifi-badge-lamp hifi-mono inline-flex items-center gap-1 px-2 py-0.5 text-[11px]">
              <Moon className="h-3 w-3" aria-hidden="true" />
              <span>{formatSleepCountdown(sleepRemaining)}</span>
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <span
            className="hifi-mono text-sm font-semibold tracking-widest sm:text-base"
            style={{ color: lampBright }}
          >
            {clockText}
          </span>
          <button
            type="button"
            aria-pressed={rackLocked}
            onClick={(e) => {
              e.stopPropagation();
              setRackLocked((prev) => !prev);
              revealControls();
            }}
            title={
              rackLocked
                ? 'Rack Lock ON — only ESC or EXIT dismisses display'
                : 'Rack Lock OFF — tap anywhere for dim dark-room controls'
            }
            className={
              rackLocked
                ? 'hifi-btn hifi-btn-lamp min-h-[2rem] px-2.5 py-1 text-xs'
                : 'hifi-btn hifi-btn-ghost min-h-[2rem] border border-[#2C3E52] px-2.5 py-1 text-xs text-[#C8D7E6]'
            }
          >
            {rackLocked ? (
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span className="hidden sm:inline">{rackLocked ? 'LOCKED' : 'RACK LOCK'}</span>
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDismiss(true);
            }}
            className="hifi-btn hifi-btn-ghost min-h-[2rem] border border-[#2C3E52] px-2.5 py-1 text-xs text-[#C8D7E6]"
          >
            EXIT
          </button>
        </div>
      </header>

      {/* Main Obsidian Glass Instrument Stage */}
      <div className="hifi-scroll mx-auto flex min-h-0 w-full max-w-6xl flex-1 flex-col justify-center gap-4 px-4 py-3 sm:gap-5 sm:px-6 sm:py-5">
        {/* Oversized Backlit Dual Curved-Arc VU Meter Bank */}
        <VuMeterBank
          mode={mode}
          duration={duration}
          volume={volume}
          muted={muted}
          trackId={track?.id}
          sampleRate={track?.sampleRate}
          bitrate={track?.bitrate}
          codec={track?.telemetry.codec}
          lampColor={lampColor}
          motionEffects={preferences.motionEffects}
          sensitivity={preferences.vuSensitivity}
          onChangeSensitivity={(vuSensitivity) => {
            updatePreferences({ vuSensitivity });
            revealControls();
          }}
          variant="screensaver"
        />

        {/* Now Playing Artwork, Mechanical Deck & Metadata Console */}
        <div className="grid min-h-0 grid-cols-1 items-center gap-4 md:grid-cols-[auto_minmax(0,1fr)_auto] md:gap-6">
          {/* Vintage LP Sleeve w/ Vinyl Peek */}
          <div className="flex items-center justify-center">
            <AlbumSleeve
              src={track?.artworkUrl}
              alt={track ? `${track.album} by ${track.artist}` : 'Standby archival sleeve'}
              badge={hiResBadge}
              showVinylPeek
              className="w-36 sm:w-44 lg:w-52"
            />
          </div>

          {/* Bold Now Playing Typography, Tuning Progress, Signal Lamps & Up-Next Strip */}
          <div className="flex min-w-0 flex-col gap-3">
            <div className="min-w-0">
              <p className="hifi-engraved text-xs tracking-[0.2em] text-[#8EA6BE]">
                {mode === 'play'
                  ? 'NOW SPINNING // STEREO LOCK'
                  : mode === 'pause'
                    ? 'TRANSPORT PAUSED'
                    : 'RECEIVER STANDBY'}
              </p>
              <h2 className="mt-0.5 truncate font-semibold text-2xl tracking-tight text-[#F4F8FC] sm:text-3xl lg:text-4xl">
                {track?.title ?? status?.currentTitle ?? 'Awaiting Audio Source'}
              </h2>
              <p className="mt-0.5 truncate text-base text-[#B6C7D8] sm:text-lg">
                {track?.artist || 'Silverface Hi-Fi Network Receiver'}
                {track?.album ? ` — ${track.album}` : ''}
              </p>
            </div>

            {/* Illuminated Tuning Dial Progress Strip */}
            <div className="rounded border border-[#223345] bg-[#060C14] px-3 py-2">
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <span className="hifi-mono font-semibold" style={{ color: lampBright }}>
                  {formatDuration(elapsedTime)}
                </span>
                <span className="hifi-engraved text-[10px] tracking-[0.18em] text-[#8DA3B8]">
                  {isLive ? 'LIVE STREAM TUNER' : `${Math.round(progressPct)}% COMPLETE`}
                </span>
                <span className="hifi-mono text-[#AFC2D6]">
                  {formatRemainingTime(elapsedTime, duration)}
                </span>
              </div>

              <div className="relative h-2.5 w-full overflow-hidden rounded-full border border-[#1E3042] bg-[#03070C]">
                <div
                  className="h-full rounded-full transition-[width] duration-200"
                  style={{
                    width: `${progressPct}%`,
                    background: `linear-gradient(90deg, ${lampAccent}, ${lampBright})`,
                    boxShadow: `0 0 10px ${lampAccent}`,
                  }}
                />
                {!isLive && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 bottom-0 w-1 -translate-x-1/2 rounded-full bg-[#FF5A36]"
                    style={{
                      left: `${progressPct}%`,
                      boxShadow: '0 0 8px rgba(255, 90, 54, 0.95)',
                    }}
                  />
                )}
              </div>
            </div>

            {/* Illuminated Signal Telemetry Lamps */}
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                { label: 'FORMAT', value: codecLabel },
                { label: 'RESOLUTION', value: resolutionLabel },
                { label: 'BITRATE', value: bitrateLabel },
                { label: 'OUTPUT GAIN', value: gainLabel },
              ].map((cell) => (
                <div
                  key={cell.label}
                  className="rounded border border-[#223447] bg-[#070E17] px-2.5 py-1.5"
                >
                  <div className="hifi-engraved text-[10px] tracking-[0.16em] text-[#8AA2B9]">
                    {cell.label}
                  </div>
                  <div
                    className="hifi-mono mt-0.5 truncate text-xs font-semibold sm:text-sm"
                    style={{ color: lampBright }}
                  >
                    {cell.value}
                  </div>
                </div>
              ))}
            </div>

            {/* Up Next Strip */}
            {upNextTrack && (
              <div className="flex items-center justify-between gap-2 rounded border border-[#1B2A3A] bg-[#060C14]/80 px-3 py-1.5 text-xs">
                <span className="hifi-engraved shrink-0 text-[10px] tracking-[0.18em] text-[#8EA6BE]">
                  UP NEXT
                </span>
                <span className="min-w-0 flex-1 truncate text-[#D7E4F0]">
                  <span className="font-semibold">{upNextTrack.title}</span>
                  {upNextTrack.artist ? ` — ${upNextTrack.artist}` : ''}
                </span>
                <span className="hifi-mono shrink-0 text-[11px] text-[#8EA6BE]">
                  {upNextTrack.duration > 0 ? formatDuration(upNextTrack.duration) : 'LIVE'}
                </span>
              </div>
            )}
          </div>

          {/* Compact Interactive Turntable / Open-Reel Companion */}
          <div className="hidden lg:block" onClick={(e) => e.stopPropagation()}>
            <TurntableDeck
              mode={mode}
              mechanism={preferences.deckMechanism}
              artworkUrl={track?.artworkUrl}
              trackTitle={track?.title}
              artistName={track?.artist}
              duration={duration}
              isHiRes={isHiRes}
              motionEffects={preferences.motionEffects}
              disabled={!activePlayer}
              onTogglePlay={() => {
                revealControls();
                void playbackControl('toggle');
              }}
              size="sm"
            />
          </div>
        </div>

        {/* Dim Dark-Room Tap-for-Controls Transport Dock (revealed on tap without exiting!) */}
        {controlsVisible && (
          <div
            onClick={(e) => e.stopPropagation()}
            role="toolbar"
            aria-label="Dark-room transport controls"
            className="mx-auto flex flex-wrap items-center justify-center gap-2 rounded-md border border-[#2B3F54] bg-[#070E18]/92 px-3.5 py-2 shadow-2xl"
          >
            <button
              type="button"
              disabled={!activePlayer}
              onClick={() => {
                revealControls();
                void playbackControl('prev');
              }}
              aria-label="Previous Track"
              className="hifi-btn min-h-[2.3rem] min-w-[2.3rem] px-2.5"
            >
              <SkipBack className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              disabled={!activePlayer}
              onClick={() => {
                revealControls();
                void playbackControl('toggle');
              }}
              aria-label={mode === 'play' ? 'Pause Playback' : 'Start Playback'}
              className="hifi-btn hifi-btn-lamp min-h-[2.4rem] min-w-[3.2rem] px-3"
            >
              {mode === 'play' ? (
                <Pause className="h-4 w-4 fill-current" aria-hidden="true" />
              ) : (
                <Play className="h-4 w-4 fill-current" aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              disabled={!activePlayer}
              onClick={() => {
                revealControls();
                void playbackControl('next');
              }}
              aria-label="Next Track"
              className="hifi-btn min-h-[2.3rem] min-w-[2.3rem] px-2.5"
            >
              <SkipForward className="h-4 w-4" aria-hidden="true" />
            </button>

            <span className="mx-1 h-5 w-px bg-[#24364A]" aria-hidden="true" />

            <button
              type="button"
              disabled={!activePlayer}
              onClick={() => {
                revealControls();
                void adjustVolume(-5);
              }}
              aria-label="Decrease volume by 5 percent"
              className="hifi-btn hifi-mono min-h-[2.3rem] px-2.5 text-xs"
            >
              <Volume1 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>-5</span>
            </button>
            <button
              type="button"
              disabled={!activePlayer}
              onClick={handleMuteToggle}
              aria-pressed={effectiveMuted}
              aria-label={effectiveMuted ? 'Unmute' : 'Mute'}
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
            <button
              type="button"
              disabled={!activePlayer}
              onClick={() => {
                revealControls();
                void adjustVolume(5);
              }}
              aria-label="Increase volume by 5 percent"
              className="hifi-btn hifi-mono min-h-[2.3rem] px-2.5 text-xs"
            >
              <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>+5</span>
            </button>
          </div>
        )}
      </div>

      {/* Bottom Interactive Speaker Zone Switcher Strip */}
      <footer
        onClick={(e) => e.stopPropagation()}
        className="hifi-safe-bottom flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[#1D2B3B] bg-[#060B11]/95 px-4 py-2 sm:px-6"
      >
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="hifi-engraved text-[11px] tracking-[0.16em] text-[#8DA3B8]">
            SPEAKER ZONES:
          </span>

          {players.length === 0 ? (
            <span className="hifi-mono text-xs text-[#9BB0C5]">NO ZONES CONNECTED</span>
          ) : (
            players.map((player) => {
              const isActive =
                activePlayer?.id.toLowerCase() === player.id.toLowerCase();
              const isSynced =
                Boolean(activeGroup?.isGroup) &&
                syncedMemberIds.has(player.id.toLowerCase());
              return (
                <button
                  key={player.id}
                  type="button"
                  aria-pressed={isActive}
                  onClick={(e) => {
                    e.stopPropagation();
                    selectPlayer(player.id);
                    revealControls();
                  }}
                  title={`Switch dark-room rack telemetry to ${player.name}`}
                  className={`inline-flex min-h-[1.9rem] cursor-pointer items-center gap-1.5 rounded border px-2 py-0.5 text-xs transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 ${
                    isActive
                      ? 'border-[var(--hifi-lamp)] bg-[#0C1B2A] text-[#F2F8FE]'
                      : isSynced
                        ? 'border-[#1F6A43] bg-[#091D14] text-[#C8F5DC] hover:border-[var(--hifi-lamp)]'
                        : 'border-[#243445] bg-[#091019] text-[#A2B6CA] hover:border-[var(--hifi-lamp)] hover:text-white'
                  }`}
                >
                  <span
                    className="hifi-jewel"
                    data-color={
                      !player.connected
                        ? 'off'
                        : isSynced
                          ? 'stereo'
                          : isActive
                            ? 'lamp'
                            : player.isPlaying
                              ? 'stereo'
                              : 'off'
                    }
                    data-lit={
                      player.connected && (isActive || isSynced || player.isPlaying)
                        ? 'true'
                        : 'false'
                    }
                  />
                  <span className="hifi-engraved max-w-[11rem] truncate text-[11px] tracking-wider">
                    {player.name}
                  </span>
                  <span className="hifi-mono text-[10px] opacity-85">
                    {player.muted ? 'MUTE' : `${Math.round(player.volume)}%`}
                  </span>
                </button>
              );
            })
          )}
        </div>

        <span className="hifi-mono hidden text-[11px] tracking-wider text-[#8AA0B5] sm:inline">
          {rackLocked
            ? 'RACK LOCKED · TAP FOR CONTROLS · ESC TO EXIT'
            : 'TAP STAGE FOR CONTROLS · ESC OR EXIT TO RETURN'}
        </span>
      </footer>
    </div>
  );
};

export default HiFiScreensaver;
