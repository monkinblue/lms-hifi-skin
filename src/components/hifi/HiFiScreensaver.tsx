import React, { useEffect, useRef, useState } from 'react';
import {
  computeSeekProgress,
  formatDuration,
  formatRemainingTime,
} from '../../lms/seekInterpolation';
import { useLms } from '../../state/LmsContext';
import { AlbumSleeve } from './AlbumSleeve';
import { TurntableDeck } from './TurntableDeck';
import { VuMeterBank } from './VuMeterBank';

export interface HiFiScreensaverProps {
  active: boolean;
  onDismiss: () => void;
}

const MOUNT_GRACE_MS = 450;
const POINTER_DISMISS_DISTANCE_PX = 12;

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
  const { status, elapsedTime, activePlayer, players, activeGroup, preferences } = useLms();
  const [clockText, setClockText] = useState<string>(() => formatClock(new Date()));

  const mountedAtRef = useRef<number>(0);
  const pointerOriginRef = useRef<{ x: number; y: number } | null>(null);
  const dismissedRef = useRef<boolean>(false);

  // Live 1Hz rack clock while screensaver is displayed
  useEffect(() => {
    if (!active) return;
    setClockText(formatClock(new Date()));
    const interval = setInterval(() => {
      setClockText(formatClock(new Date()));
    }, 1000);
    return () => clearInterval(interval);
  }, [active]);

  // 450ms mount grace window + >12px pointermove / click / keypress dismissal
  useEffect(() => {
    if (!active) {
      pointerOriginRef.current = null;
      dismissedRef.current = false;
      return;
    }

    mountedAtRef.current = Date.now();
    pointerOriginRef.current = null;
    dismissedRef.current = false;

    const triggerDismiss = () => {
      if (dismissedRef.current) return;
      if (Date.now() - mountedAtRef.current < MOUNT_GRACE_MS) return;
      dismissedRef.current = true;
      onDismiss();
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (Date.now() - mountedAtRef.current < MOUNT_GRACE_MS) {
        pointerOriginRef.current = { x: e.clientX, y: e.clientY };
        return;
      }
      if (!pointerOriginRef.current) {
        pointerOriginRef.current = { x: e.clientX, y: e.clientY };
        return;
      }
      const dx = e.clientX - pointerOriginRef.current.x;
      const dy = e.clientY - pointerOriginRef.current.y;
      if (Math.hypot(dx, dy) > POINTER_DISMISS_DISTANCE_PX) {
        triggerDismiss();
      }
    };

    const handlePointerDown = () => {
      triggerDismiss();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      triggerDismiss();
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerdown', handlePointerDown, { passive: true });
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [active, onDismiss]);

  if (!active) return null;

  const track = status?.currentTrack ?? null;
  const mode = status?.mode ?? 'stop';
  const duration = status?.duration ?? track?.duration ?? 0;
  const volume = status?.volume ?? activePlayer?.volume ?? 0;
  const muted = status?.muted ?? activePlayer?.muted ?? false;
  const isLive = duration <= 0 && Boolean(track?.remote || status?.isRemote);
  const progressPct = isLive ? 100 : computeSeekProgress(elapsedTime, duration);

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
  const hiResBadge = track?.telemetry.isHiRes
    ? 'HI-RES'
    : track?.telemetry.isLossless
      ? codecLabel
      : undefined;

  const syncedMemberIds = new Set(
    (activeGroup?.members ?? []).map((m) => m.id.toLowerCase()),
  );

  return (
    <div
      data-finish="blackglass"
      data-lamp={lampColor}
      data-motion={preferences.motionEffects ? 'on' : 'off'}
      role="region"
      aria-label="Ambient dual-VU audiophile rack display"
      className="fixed inset-0 z-50 flex h-[100dvh] w-full flex-col overflow-hidden bg-[#04070B] text-[#EFF5FB] select-none"
      style={{
        backgroundImage: `radial-gradient(ellipse at 50% 8%, ${lampAmbient} 0%, #05090F 54%, #020407 100%)`,
      }}
    >
      {/* Top Rack Display Header */}
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-[#1D2B3B] bg-[#060B11]/90 px-4 py-2.5 sm:px-6">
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
        </div>

        <div className="flex shrink-0 items-center gap-3">
          <span
            className="hifi-mono text-sm font-semibold tracking-widest sm:text-base"
            style={{ color: lampBright }}
          >
            {clockText}
          </span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDismiss();
            }}
            className="hifi-btn hifi-btn-ghost border border-[#2C3E52] px-2.5 py-1 text-xs text-[#C8D7E6]"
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
          elapsedTime={elapsedTime}
          duration={duration}
          volume={volume}
          muted={muted}
          trackId={track?.id}
          sampleRate={track?.sampleRate}
          bitrate={track?.bitrate}
          codec={track?.telemetry.codec}
          lampColor={lampColor}
          motionEffects={preferences.motionEffects}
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

          {/* Bold Now Playing Typography, Tuning Progress & Illuminated Signal Lamps */}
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
          </div>

          {/* Compact Spinning Turntable / Open-Reel Companion (Desktop Screens) */}
          <div className="hidden lg:block">
            <TurntableDeck
              mode={mode}
              mechanism={preferences.deckMechanism}
              artworkUrl={track?.artworkUrl}
              trackTitle={track?.title}
              artistName={track?.artist}
              elapsedTime={elapsedTime}
              duration={duration}
              motionEffects={preferences.motionEffects}
              size="sm"
            />
          </div>
        </div>
      </div>

      {/* Bottom Speaker Zone Sync Strip */}
      <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[#1D2B3B] bg-[#060B11]/95 px-4 py-2 sm:px-6">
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
                <span
                  key={player.id}
                  className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-xs ${
                    isActive
                      ? 'border-[var(--hifi-lamp)] bg-[#0C1B2A] text-[#F2F8FE]'
                      : isSynced
                        ? 'border-[#1F6A43] bg-[#091D14] text-[#C8F5DC]'
                        : 'border-[#243445] bg-[#091019] text-[#A2B6CA]'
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
                </span>
              );
            })
          )}
        </div>

        <span className="hifi-mono hidden text-[11px] tracking-wider text-[#8AA0B5] sm:inline">
          MOVE POINTER OR PRESS ANY KEY TO RETURN
        </span>
      </footer>
    </div>
  );
};

export default HiFiScreensaver;
