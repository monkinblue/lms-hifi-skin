import React, { useMemo } from 'react';
import {
  ArrowRight,
  Disc3,
  Gauge,
  Link2,
  ListMusic,
  Play,
  Radio,
  Speaker,
  Star,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { DeckTabId } from '@/components/deck';
import { AlbumSleeve, TurntableDeck, VuMeterBank } from '@/components/hifi';
import { formatDuration, formatRemainingTime } from '@/lms/seekInterpolation';
import type { DeckMechanism } from '@/lms/types';
import { useLms, usePlaybackClock } from '@/state';

export interface ReceiverDeckViewProps {
  onNavigate: (tab: DeckTabId) => void;
  scrubPreview?: { active: boolean; seconds: number };
}

/** Isolated 4 Hz timecode readout leaf so ReceiverDeckView does not re-render at 4 Hz. */
const DeckTimecode: React.FC<{
  duration: number;
  scrubPreview?: { active: boolean; seconds: number };
}> = ({ duration, scrubPreview }) => {
  const { elapsedTime } = usePlaybackClock();
  const displayElapsed = scrubPreview?.active ? scrubPreview.seconds : elapsedTime;
  return (
    <span className="hifi-mono font-semibold text-[var(--hifi-text)]">
      {formatDuration(displayElapsed)} / {duration > 0 ? formatDuration(duration) : 'LIVE'}
    </span>
  );
};

/** Isolated 4 Hz remaining-time badge leaf. */
const DeckRemainingBadge: React.FC<{
  duration: number;
  scrubPreview?: { active: boolean; seconds: number };
}> = ({ duration, scrubPreview }) => {
  const { elapsedTime } = usePlaybackClock();
  const displayElapsed = scrubPreview?.active ? scrubPreview.seconds : elapsedTime;
  return (
    <span className="hifi-badge hifi-mono px-2 py-0.5 text-[11px]">
      REM {formatRemainingTime(displayElapsed, duration)}
    </span>
  );
};

export const ReceiverDeckView: React.FC<ReceiverDeckViewProps> = ({
  onNavigate,
  scrubPreview,
}) => {
  const {
    status,
    activePlayer,
    activeGroup,
    syncGroups,
    players,
    preferences,
    updatePreferences,
    selectPlayer,
    playbackControl,
    jumpToQueueIndex,
    favoriteUrls,
    toggleFavorite,
    screensaverActive,
    engageScreensaver,
  } = useLms();

  const track = status?.currentTrack ?? null;
  const mode = status?.mode ?? 'stop';
  const duration = status?.duration ?? track?.duration ?? 0;
  const volume = status?.volume ?? activePlayer?.volume ?? 0;
  const muted = Boolean(status?.muted ?? activePlayer?.muted);
  const telemetry = track?.telemetry;
  const isHiRes = Boolean(telemetry?.isHiRes);
  const isFavorited = Boolean(track?.url && favoriteUrls.has(track.url));

  const upNextTracks = useMemo(() => {
    if (!status || status.queue.length === 0) return [];
    const curIdx = status.playlistCurIndex;
    const baseStart = status.queueWindowStart;
    return status.queue
      .map((item, idx) => ({
        track: item,
        absIndex: item.playlistIndex ?? baseStart + idx,
      }))
      .filter((entry) => entry.absIndex > curIdx)
      .slice(0, 5);
  }, [status]);

  const setMechanism = (deckMechanism: DeckMechanism) => {
    updatePreferences({ deckMechanism });
  };

  const sleeveBadge = telemetry?.isHiRes
    ? 'HI-RES'
    : telemetry?.isLiveStream
      ? 'LIVE'
      : telemetry?.isLossless
        ? telemetry.codec
        : undefined;

  const telemetryCells = [
    { label: 'FORMAT', value: telemetry?.codec ?? '---', highlight: Boolean(telemetry?.isLossless) },
    { label: 'BITRATE', value: telemetry?.bitrateLabel ?? '---', highlight: false },
    {
      label: 'SAMPLE RATE',
      value: telemetry?.sampleRateLabel ?? '---',
      highlight: isHiRes,
    },
    {
      label: 'BIT DEPTH',
      value: telemetry?.bitDepthLabel ?? '---',
      highlight: isHiRes,
    },
    {
      label: 'SOURCE',
      value: status?.isRemote
        ? track?.remoteTitle?.slice(0, 18) || 'NETWORK STREAM'
        : track
          ? 'LOCAL MASTER'
          : 'STANDBY',
      highlight: Boolean(status?.isRemote),
    },
    {
      label: 'ZONE',
      value: activePlayer?.name ?? 'UNASSIGNED',
      highlight: false,
    },
    {
      label: 'SYNC',
      value: activeGroup?.isGroup ? `LINKED ×${activeGroup.members.length}` : 'SOLO',
      highlight: Boolean(activeGroup?.isGroup),
    },
    {
      label: 'STATE',
      value:
        status && !status.power
          ? 'STANDBY OFF'
          : mode === 'play'
            ? 'PLAYING'
            : mode === 'pause'
              ? 'PAUSED'
              : 'STOPPED',
      highlight: mode === 'play',
    },
  ];

  const speedStamp =
    preferences.deckMechanism === 'vinyl'
      ? isHiRes
        ? '45 RPM HI-RES QUARTZ'
        : '33⅓ RPM QUARTZ LOCK'
      : isHiRes
        ? '15 IPS HI-RES MASTER'
        : '7½ IPS NAB EQ';

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-4">
      {/* Recessed Backlit Dual Analog VU Meter Bank — paused while screensaver is open (zero dual 60fps loops) */}
      <VuMeterBank
        mode={mode}
        elapsedTime={scrubPreview?.active ? scrubPreview.seconds : undefined}
        duration={duration}
        volume={volume}
        muted={muted}
        trackId={track?.id}
        sampleRate={track?.sampleRate}
        bitrate={track?.bitrate}
        codec={telemetry?.codec}
        lampColor={preferences.lampColor}
        motionEffects={preferences.motionEffects}
        sensitivity={preferences.vuSensitivity}
        onChangeSensitivity={(vuSensitivity) => updatePreferences({ vuSensitivity })}
        paused={screensaverActive}
        variant="deck"
      />

      {/* Center Stage: Interactive Mechanical Deck + Now Playing & Telemetry */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Mechanical Turntable / Open-Reel Deck */}
        <section
          aria-label="Analog Playback Mechanism"
          className="hifi-panel flex flex-col justify-between gap-3 rounded-md p-3.5 lg:col-span-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Disc3 className="h-4 w-4 text-[var(--hifi-text-muted)]" aria-hidden="true" />
              <h2 className="hifi-engraved text-xs font-bold tracking-[0.14em] text-[var(--hifi-text)] uppercase">
                {preferences.deckMechanism === 'vinyl'
                  ? 'DIRECT-DRIVE TURNTABLE'
                  : 'OPEN-REEL MASTER DECK'}
              </h2>
            </div>

            <div
              className="flex items-center gap-1"
              role="group"
              aria-label="Deck Mechanism Selector"
            >
              <button
                type="button"
                aria-pressed={preferences.deckMechanism === 'vinyl'}
                onClick={() => setMechanism('vinyl')}
                className="hifi-btn hifi-btn-latch min-h-[2rem] px-2.5 text-[10px] font-bold tracking-wider uppercase"
              >
                Vinyl
              </button>
              <button
                type="button"
                aria-pressed={preferences.deckMechanism === 'reel'}
                onClick={() => setMechanism('reel')}
                className="hifi-btn hifi-btn-latch min-h-[2rem] px-2.5 text-[10px] font-bold tracking-wider uppercase"
              >
                Reel
              </button>
            </div>
          </div>

          <div className="flex flex-1 items-center justify-center py-1">
            <TurntableDeck
              mode={mode}
              mechanism={preferences.deckMechanism}
              artworkUrl={track?.artworkUrl}
              trackTitle={track?.title}
              artistName={track?.artist}
              elapsedTime={scrubPreview?.active ? scrubPreview.seconds : undefined}
              duration={duration}
              isHiRes={isHiRes}
              isSeeking={Boolean(scrubPreview?.active)}
              motionEffects={preferences.motionEffects}
              disabled={!activePlayer}
              onTogglePlay={() => void playbackControl('toggle')}
              size="md"
              className="w-full"
            />
          </div>

          <div className="flex items-center justify-between gap-2 border-t border-[var(--hifi-border)] pt-2 text-[11px]">
            <span
              className={`hifi-mono ${
                isHiRes ? 'font-semibold text-[var(--hifi-lamp-text)]' : 'text-[var(--hifi-text-muted)]'
              }`}
            >
              {speedStamp}
            </span>
            <DeckTimecode duration={duration} scrubPreview={scrubPreview} />
          </div>
        </section>

        {/* Now Playing Rack & 8-Cell Signal Telemetry */}
        <section
          aria-label="Now Playing and Audio Telemetry"
          className="hifi-panel flex flex-col justify-between gap-4 rounded-md p-4 lg:col-span-7"
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
            <AlbumSleeve
              src={track?.artworkUrl}
              alt={track ? `${track.album || track.title} cover art` : 'No record loaded'}
              badge={sleeveBadge}
              showVinylPeek
              className="h-32 w-32 shrink-0 self-center sm:h-40 sm:w-40 sm:self-start"
            />

            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="hifi-engraved text-[11px] font-bold tracking-[0.16em] text-[var(--hifi-text-muted)] uppercase">
                  NOW SPINNING
                  {status && status.playlistTracks > 0 && status.playlistCurIndex >= 0
                    ? ` · TRACK ${status.playlistCurIndex + 1} OF ${status.playlistTracks}`
                    : ''}
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {track?.url && (
                    <button
                      type="button"
                      aria-pressed={isFavorited}
                      onClick={() =>
                        void toggleFavorite({
                          url: track.url!,
                          title: track.artist ? `${track.title} — ${track.artist}` : track.title,
                          type: track.remote ? 'audio' : 'audio',
                          icon: track.artworkUrl,
                        })
                      }
                      aria-label={isFavorited ? 'Remove from Favorites' : 'Add to Favorites'}
                      title={isFavorited ? 'Remove from LMS Favorites' : 'Save to LMS Favorites'}
                      className={
                        isFavorited
                          ? 'hifi-btn hifi-btn-lamp min-h-[2rem] px-2 text-[10px] font-bold tracking-wider uppercase'
                          : 'hifi-btn min-h-[2rem] px-2 text-[10px] font-bold tracking-wider uppercase'
                      }
                    >
                      <Star
                        className={`h-3.5 w-3.5 ${isFavorited ? 'fill-current' : ''}`}
                        aria-hidden="true"
                      />
                      <span className="hidden sm:inline">{isFavorited ? 'Saved' : 'Fav'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={engageScreensaver}
                    className="hifi-btn hifi-btn-lamp min-h-[2rem] px-2.5 text-[10px] font-bold tracking-wider uppercase"
                  >
                    <Gauge className="h-3 w-3" aria-hidden="true" />
                    <span>VU Display</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('vault')}
                    className="hifi-btn min-h-[2rem] px-2.5 text-[10px] font-bold tracking-wider uppercase"
                  >
                    <span>Browse Crate</span>
                  </button>
                </div>
              </div>

              <h1 className="truncate text-xl font-bold tracking-tight text-[var(--hifi-text)] sm:text-2xl">
                {track?.title ?? 'Receiver Standby'}
              </h1>

              <p className="truncate text-sm font-medium text-[var(--hifi-text)] sm:text-base">
                {track?.artist ?? (activePlayer ? activePlayer.name : 'No active zone')}
              </p>

              <p className="truncate text-xs text-[var(--hifi-text-muted)] sm:text-sm">
                {track
                  ? [
                      track.album || track.remoteTitle,
                      track.year ? String(track.year) : null,
                      track.genre,
                    ]
                      .filter(Boolean)
                      .join(' · ')
                  : 'Select an album, favorite, or internet radio stream from Crate Vault.'}
              </p>

              <div className="mt-1 flex flex-wrap items-center gap-2">
                {telemetry && (
                  <span className="hifi-badge hifi-badge-lamp hifi-mono px-2 py-0.5 text-[11px] font-semibold">
                    {telemetry.summary}
                  </span>
                )}
                {duration > 0 ? (
                  <DeckRemainingBadge duration={duration} scrubPreview={scrubPreview} />
                ) : track ? (
                  <span className="hifi-badge hifi-badge-lamp hifi-mono flex items-center gap-1 px-2 py-0.5 text-[11px]">
                    <Radio className="h-3 w-3" aria-hidden="true" />
                    LIVE TUNER
                  </span>
                ) : null}
              </div>
            </div>
          </div>

          {/* 8-Cell Recessed Glass Hi-Res Signal Telemetry Strip */}
          <div
            className="hifi-glass-bay rounded-md p-2.5"
            aria-label="Audio Signal Telemetry"
          >
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {telemetryCells.map((cell) => (
                <div
                  key={cell.label}
                  className="min-w-0 rounded border border-white/10 bg-black/30 px-2.5 py-1.5"
                >
                  <div className="hifi-engraved text-[10px] font-semibold tracking-[0.14em] text-slate-400 uppercase">
                    {cell.label}
                  </div>
                  <div
                    className={`hifi-mono mt-0.5 truncate text-xs font-semibold ${
                      cell.highlight
                        ? 'text-[var(--hifi-lamp-bright,var(--hifi-lamp))]'
                        : 'text-slate-100'
                    }`}
                    title={cell.value}
                  >
                    {cell.value}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>

      {/* Lower Companion Modules: Up-Next 5-Track Jump Queue & Active Speaker Zones Summary */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Up-Next 5-Track Jump Queue */}
        <section
          aria-label="Up Next Queue Preview"
          className="hifi-panel flex flex-col gap-3 rounded-md p-3.5 lg:col-span-7"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ListMusic className="h-4 w-4 text-[var(--hifi-text-muted)]" aria-hidden="true" />
              <h2 className="hifi-engraved text-xs font-bold tracking-[0.14em] text-[var(--hifi-text)] uppercase">
                UP NEXT ON DECK
              </h2>
              {status && status.playlistTracks > 0 && (
                <span className="hifi-badge hifi-mono px-1.5 py-0.5 text-[10px]">
                  {status.playlistTracks} TRACKS
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => onNavigate('queue')}
              className="hifi-btn min-h-[2rem] px-2.5 text-[11px] font-semibold tracking-wider uppercase"
            >
              <span>Cue Sheet</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          {upNextTracks.length === 0 ? (
            <div className="hifi-panel-recessed rounded p-4 text-center text-xs text-[var(--hifi-text-muted)]">
              No additional tracks queued after current selection. Open Crate Vault to load an
              album or playlist.
            </div>
          ) : (
            <ul className="flex flex-col gap-1.5">
              {upNextTracks.map(({ track: nextTrack, absIndex }) => (
                <li key={`${nextTrack.id}-${absIndex}`}>
                  <button
                    type="button"
                    onClick={() => void jumpToQueueIndex(absIndex)}
                    className="hifi-panel-recessed group flex w-full items-center gap-2.5 rounded px-2.5 py-2 text-left transition-colors hover:border-[var(--hifi-lamp)] focus-visible:outline-2 focus-visible:outline-offset-2"
                  >
                    <span className="hifi-mono w-7 shrink-0 text-right text-[11px] text-[var(--hifi-text-muted)]">
                      #{String(absIndex + 1).padStart(2, '0')}
                    </span>
                    <Play
                      className="h-3.5 w-3.5 shrink-0 text-[var(--hifi-text-muted)] transition-colors group-hover:text-[var(--hifi-lamp-text)]"
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-semibold text-[var(--hifi-text)]">
                        {nextTrack.title}
                      </div>
                      <div className="truncate text-[11px] text-[var(--hifi-text-muted)]">
                        {nextTrack.artist}
                        {nextTrack.album ? ` · ${nextTrack.album}` : ''}
                      </div>
                    </div>
                    {nextTrack.telemetry.codec !== '---' && (
                      <span className="hifi-badge hifi-mono hidden shrink-0 px-1.5 py-0.5 text-[9px] sm:inline-flex">
                        {nextTrack.telemetry.codec}
                      </span>
                    )}
                    <span className="hifi-mono shrink-0 text-[11px] text-[var(--hifi-text-muted)]">
                      {nextTrack.duration > 0 ? formatDuration(nextTrack.duration) : 'LIVE'}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Active Speaker Zones Summary */}
        <section
          aria-label="Active Speaker Zones Summary"
          className="hifi-panel flex flex-col gap-3 rounded-md p-3.5 lg:col-span-5"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Speaker className="h-4 w-4 text-[var(--hifi-text-muted)]" aria-hidden="true" />
              <h2 className="hifi-engraved text-xs font-bold tracking-[0.14em] text-[var(--hifi-text)] uppercase">
                SPEAKER ZONES
              </h2>
              <span className="hifi-badge hifi-mono px-1.5 py-0.5 text-[10px]">
                {players.length}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('zones')}
              className="hifi-btn min-h-[2rem] px-2.5 text-[11px] font-semibold tracking-wider uppercase"
            >
              <span>Zone Matrix</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          {syncGroups.length === 0 ? (
            <div className="hifi-panel-recessed rounded p-4 text-center text-xs text-[var(--hifi-text-muted)]">
              No LMS players currently registered.
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {syncGroups.map((group) => (
                <div
                  key={group.id}
                  className="hifi-panel-recessed flex flex-col gap-1.5 rounded p-2.5"
                >
                  {group.isGroup && (
                    <div className="flex items-center justify-between gap-2 border-b border-[var(--hifi-border)] pb-1 text-[10px]">
                      <span className="hifi-engraved flex items-center gap-1 font-bold tracking-wider text-[var(--hifi-text)] uppercase">
                        <Link2 className="h-3 w-3 text-[var(--hifi-lamp-text)]" aria-hidden="true" />
                        SYNC GROUP ({group.members.length} ZONES)
                      </span>
                      <span className="hifi-mono text-[var(--hifi-text-muted)]">
                        AVG {group.allMuted ? 'MUTE' : `${group.averageVolume}%`}
                      </span>
                    </div>
                  )}

                  {group.members.map((zone) => {
                    const isSelected =
                      activePlayer?.id.toLowerCase() === zone.id.toLowerCase();
                    const isLeader = group.isGroup && group.leader.id === zone.id;

                    return (
                      <button
                        key={zone.id}
                        type="button"
                        onClick={() => selectPlayer(zone.id)}
                        aria-pressed={isSelected}
                        className={`flex w-full items-center justify-between gap-2 rounded px-2.5 py-1.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 ${
                          isSelected
                            ? 'hifi-glass-bay border-[var(--hifi-lamp)]'
                            : 'hover:bg-black/5'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            className="hifi-jewel"
                            data-color={
                              !zone.connected
                                ? 'red'
                                : zone.mode === 'play'
                                  ? 'stereo'
                                  : zone.power
                                    ? 'amber'
                                    : 'off'
                            }
                            data-lit={zone.connected && zone.power ? 'true' : 'false'}
                            aria-hidden="true"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate text-xs font-semibold text-[var(--hifi-text)]">
                                {zone.name}
                              </span>
                              {isLeader && (
                                <span className="hifi-badge hifi-badge-lamp px-1 py-0 text-[9px] font-bold uppercase">
                                  MASTER
                                </span>
                              )}
                            </div>
                            <span className="hifi-mono block truncate text-[10px] text-[var(--hifi-text-muted)]">
                              {zone.modelName || zone.model} · {zone.mode.toUpperCase()}
                            </span>
                          </div>
                        </div>

                        <div className="hifi-mono flex shrink-0 items-center gap-1 text-[11px] text-[var(--hifi-text-muted)]">
                          {zone.muted ? (
                            <VolumeX
                              className="h-3.5 w-3.5 text-[var(--hifi-danger-text)]"
                              aria-hidden="true"
                            />
                          ) : (
                            <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          <span>{zone.muted ? 'MUTE' : `${zone.volume}%`}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
