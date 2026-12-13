import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Crosshair,
  ListMusic,
  Play,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { ConfirmDialog } from '@/components/deck';
import { AlbumSleeve } from '@/components/hifi';
import { formatDuration } from '@/lms/seekInterpolation';
import type { Track } from '@/lms/types';
import { useLms } from '@/state';

const QUEUE_SLICE_LIMIT = 100;

export const CueSheetView: React.FC = () => {
  const {
    status,
    activePlayer,
    activePlayerId,
    jumpToQueueIndex,
    moveQueueItem,
    removeQueueIndex,
    clearQueue,
    saveQueueAsPlaylist,
    loadQueueSlice,
  } = useLms();

  const [customWindowStart, setCustomWindowStart] = useState<number | null>(null);
  const [customTracks, setCustomTracks] = useState<Track[]>([]);
  const [sliceLoading, setSliceLoading] = useState<boolean>(false);
  const [sliceError, setSliceError] = useState<string | null>(null);
  const [mutating, setMutating] = useState<boolean>(false);

  const [playlistName, setPlaylistName] = useState<string>('');
  const [clearConfirmOpen, setClearConfirmOpen] = useState<boolean>(false);

  const mutatingRef = useRef<boolean>(false);
  const sliceReqSeqRef = useRef<number>(0);

  const totalTracks = status?.playlistTracks ?? 0;
  const activeIndex = status?.playlistCurIndex ?? -1;

  // Reset custom paging when active zone changes
  useEffect(() => {
    sliceReqSeqRef.current += 1;
    setCustomWindowStart(null);
    setCustomTracks([]);
    setSliceError(null);
  }, [activePlayerId]);

  const fetchWindow = useCallback(
    async (start: number) => {
      if (totalTracks <= 0) {
        setCustomWindowStart(null);
        setCustomTracks([]);
        return;
      }
      const maxStart = Math.max(
        0,
        Math.floor((totalTracks - 1) / QUEUE_SLICE_LIMIT) * QUEUE_SLICE_LIMIT,
      );
      const clampedStart = Math.max(0, Math.min(maxStart, Math.floor(start)));
      const seq = ++sliceReqSeqRef.current;
      setSliceLoading(true);
      setSliceError(null);
      try {
        const tracks = await loadQueueSlice(clampedStart, QUEUE_SLICE_LIMIT);
        if (seq !== sliceReqSeqRef.current) return;
        setCustomWindowStart(clampedStart);
        setCustomTracks(tracks);
      } catch (err) {
        if (seq !== sliceReqSeqRef.current) return;
        setSliceError(err instanceof Error ? err.message : String(err));
      } finally {
        if (seq === sliceReqSeqRef.current) {
          setSliceLoading(false);
        }
      }
    },
    [loadQueueSlice, totalTracks],
  );

  // Auto-clamp stale custom slice if queue shrank or was cleared externally
  useEffect(() => {
    if (customWindowStart === null) return;
    if (totalTracks === 0) {
      setCustomWindowStart(null);
      setCustomTracks([]);
      return;
    }
    if (customWindowStart >= totalTracks) {
      const clampedStart = Math.max(
        0,
        Math.floor((totalTracks - 1) / QUEUE_SLICE_LIMIT) * QUEUE_SLICE_LIMIT,
      );
      void fetchWindow(clampedStart);
    }
  }, [customWindowStart, totalTracks, fetchWindow]);

  const effectiveStart =
    customWindowStart !== null ? customWindowStart : (status?.queueWindowStart ?? 0);
  const displayedTracks = useMemo(
    () => (customWindowStart !== null ? customTracks : (status?.queue ?? [])),
    [customTracks, customWindowStart, status?.queue],
  );

  const windowEnd =
    displayedTracks.length > 0 ? effectiveStart + displayedTracks.length : effectiveStart;

  const canPagePrev = effectiveStart > 0;
  const canPageNext = windowEnd < totalTracks;

  const runLockedMutation = async (fn: () => Promise<void>) => {
    if (mutatingRef.current) return;
    mutatingRef.current = true;
    setMutating(true);
    try {
      await fn();
    } finally {
      mutatingRef.current = false;
      setMutating(false);
    }
  };

  const handleMove = (fromIdx: number, toIdx: number) =>
    runLockedMutation(async () => {
      await moveQueueItem(fromIdx, toIdx);
      if (customWindowStart !== null) {
        await fetchWindow(customWindowStart);
      }
    });

  const handleRemove = (idx: number) =>
    runLockedMutation(async () => {
      await removeQueueIndex(idx);
      if (customWindowStart !== null) {
        const nextTotal = Math.max(0, totalTracks - 1);
        if (nextTotal === 0) {
          setCustomWindowStart(null);
          setCustomTracks([]);
        } else {
          const safeStart =
            customWindowStart >= nextTotal
              ? Math.max(0, Math.floor((nextTotal - 1) / QUEUE_SLICE_LIMIT) * QUEUE_SLICE_LIMIT)
              : customWindowStart;
          await fetchWindow(safeStart);
        }
      }
    });

  const handleSavePlaylist = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = playlistName.trim();
    if (!trimmed || mutatingRef.current) return;
    await runLockedMutation(async () => {
      await saveQueueAsPlaylist(trimmed);
      setPlaylistName('');
    });
  };

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-4">
      {/* Cue Sheet Header & Window Navigation */}
      <section
        aria-label="Queue Controls and Pagination"
        className="hifi-panel flex flex-col gap-3 rounded-md p-3.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <ListMusic className="h-4 w-4 text-[var(--hifi-lamp-text)]" aria-hidden="true" />
              <h1 className="hifi-engraved text-sm font-bold tracking-[0.14em] text-[var(--hifi-text)] uppercase">
                PLAYBACK CUE SHEET
              </h1>
              <span className="hifi-badge hifi-badge-lamp hifi-mono px-1.5 py-0.5 text-[10px]">
                {totalTracks} TRACK{totalTracks === 1 ? '' : 'S'}
              </span>
              {activeIndex >= 0 && totalTracks > 0 && (
                <span className="hifi-badge hifi-mono px-1.5 py-0.5 text-[10px]">
                  ACTIVE #{activeIndex + 1}
                </span>
              )}
            </div>
            <p className="hifi-mono mt-0.5 text-[11px] text-[var(--hifi-text-muted)]">
              {activePlayer ? activePlayer.name : 'No active zone'}
              {totalTracks > 0
                ? ` · SHOWING ${Math.min(effectiveStart + 1, totalTracks)}–${Math.min(windowEnd, totalTracks)} OF ${totalTracks}`
                : ' · QUEUE EMPTY'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={!canPagePrev || sliceLoading || mutating}
              onClick={() => void fetchWindow(Math.max(0, effectiveStart - QUEUE_SLICE_LIMIT))}
              className="hifi-btn min-h-[2.1rem] px-2.5 text-[11px] font-semibold uppercase"
            >
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Prev</span>
            </button>

            <button
              type="button"
              disabled={totalTracks === 0 || sliceLoading || mutating}
              onClick={() => {
                sliceReqSeqRef.current += 1;
                setCustomWindowStart(null);
                setCustomTracks([]);
              }}
              className="hifi-btn hifi-btn-lamp min-h-[2.1rem] px-2.5 text-[11px] font-semibold uppercase"
            >
              <Crosshair className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Center Active</span>
            </button>

            <button
              type="button"
              disabled={!canPageNext || sliceLoading || mutating}
              onClick={() => void fetchWindow(effectiveStart + QUEUE_SLICE_LIMIT)}
              className="hifi-btn min-h-[2.1rem] px-2.5 text-[11px] font-semibold uppercase"
            >
              <span>Next</span>
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Save Playlist & Clear Queue Action Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--hifi-border)] pt-3">
          <form
            onSubmit={(e) => void handleSavePlaylist(e)}
            className="flex min-w-0 flex-1 flex-wrap items-center gap-2"
          >
            <input
              type="text"
              value={playlistName}
              onChange={(e) => setPlaylistName(e.target.value)}
              aria-label="Save queue as playlist name"
              placeholder="Save current cue sheet as playlist..."
              disabled={totalTracks === 0 || mutating}
              className="hifi-input min-h-[2.2rem] min-w-[13rem] flex-1 sm:max-w-sm px-3 text-xs"
            />
            <button
              type="submit"
              disabled={totalTracks === 0 || playlistName.trim().length === 0 || mutating}
              className="hifi-btn min-h-[2.2rem] px-3 text-xs font-semibold tracking-wider uppercase"
            >
              <Save className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Save Playlist</span>
            </button>
          </form>

          <button
            type="button"
            disabled={totalTracks === 0 || mutating}
            onClick={() => setClearConfirmOpen(true)}
            className="hifi-btn hifi-btn-danger min-h-[2.2rem] px-3 text-xs font-semibold tracking-wider uppercase"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Clear Queue</span>
          </button>
        </div>
      </section>

      {sliceError && (
        <div
          role="alert"
          className="hifi-glass-bay rounded-md border border-red-500/60 px-3 py-2 text-xs text-red-200"
        >
          {sliceError}
        </div>
      )}

      {/* Cue Sheet Track List */}
      <section aria-label="Queued Tracks" className="hifi-panel rounded-md p-3.5">
        {sliceLoading ? (
          <div className="hifi-panel-recessed rounded p-8 text-center text-xs text-[var(--hifi-text-muted)]">
            Loading queue slice...
          </div>
        ) : displayedTracks.length === 0 ? (
          <div className="hifi-panel-recessed rounded p-8 text-center text-xs text-[var(--hifi-text-muted)]">
            Cue sheet is currently empty. Load an album, playlist, or tuner station from Crate
            Vault.
          </div>
        ) : (
          <ol className="flex flex-col gap-1.5">
            {displayedTracks.map((track, idx) => {
              const absIndex = track.playlistIndex ?? effectiveStart + idx;
              const isCurrent = absIndex === activeIndex;

              return (
                <li
                  key={`${track.id}-${absIndex}`}
                  className={`flex items-center justify-between gap-2 rounded-md px-2.5 py-2 transition-colors ${
                    isCurrent
                      ? 'hifi-glass-bay border border-[var(--hifi-lamp)] text-slate-100'
                      : 'hifi-panel-recessed'
                  }`}
                >
                  <button
                    type="button"
                    disabled={mutating}
                    onClick={() => void jumpToQueueIndex(absIndex)}
                    className="group flex min-w-0 flex-1 items-center gap-2.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2"
                  >
                    <span
                      className={`hifi-mono w-8 shrink-0 text-right text-xs ${
                        isCurrent
                          ? 'font-bold text-[var(--hifi-lamp-bright,var(--hifi-lamp))]'
                          : 'text-[var(--hifi-text-muted)]'
                      }`}
                    >
                      #{String(absIndex + 1).padStart(2, '0')}
                    </span>

                    <AlbumSleeve
                      src={track.artworkUrl}
                      alt={track.title}
                      className="hidden h-9 w-9 shrink-0 sm:block"
                    />

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        {isCurrent && (
                          <span
                            className="hifi-jewel"
                            data-color="lamp"
                            data-lit="true"
                            aria-hidden="true"
                          />
                        )}
                        <span
                          className={`truncate text-sm font-semibold ${
                            isCurrent ? 'text-white' : 'text-[var(--hifi-text)]'
                          }`}
                        >
                          {track.title}
                        </span>
                        {isCurrent && (
                          <span className="hifi-badge hifi-badge-lamp shrink-0 px-1.5 py-0 text-[9px] font-bold uppercase">
                            ON DECK
                          </span>
                        )}
                      </div>
                      <p
                        className={`truncate text-xs ${
                          isCurrent ? 'text-slate-300' : 'text-[var(--hifi-text-muted)]'
                        }`}
                      >
                        {track.artist}
                        {track.album ? ` · ${track.album}` : ''}
                      </p>
                    </div>
                  </button>

                  <div className="flex shrink-0 items-center gap-1">
                    {track.telemetry.codec !== '---' && (
                      <span className="hifi-badge hifi-mono hidden px-1.5 py-0.5 text-[10px] md:inline-flex">
                        {track.telemetry.codec}
                      </span>
                    )}
                    <span
                      className={`hifi-mono mr-1 text-xs ${
                        isCurrent ? 'text-slate-200' : 'text-[var(--hifi-text-muted)]'
                      }`}
                    >
                      {track.duration > 0 ? formatDuration(track.duration) : 'LIVE'}
                    </span>

                    <button
                      type="button"
                      disabled={mutating}
                      onClick={() => void jumpToQueueIndex(absIndex)}
                      aria-label={`Cue track ${absIndex + 1}: ${track.title}`}
                      title="Cue Track"
                      className="hifi-btn min-h-[2rem] min-w-[2rem] px-1.5"
                    >
                      <Play className="h-3 w-3 fill-current" aria-hidden="true" />
                    </button>

                    <button
                      type="button"
                      disabled={absIndex <= 0 || mutating}
                      onClick={() => void handleMove(absIndex, absIndex - 1)}
                      aria-label={`Move ${track.title} up`}
                      title="Move Up"
                      className="hifi-btn min-h-[2rem] min-w-[2rem] px-1.5"
                    >
                      <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>

                    <button
                      type="button"
                      disabled={absIndex >= totalTracks - 1 || mutating}
                      onClick={() => void handleMove(absIndex, absIndex + 1)}
                      aria-label={`Move ${track.title} down`}
                      title="Move Down"
                      className="hifi-btn min-h-[2rem] min-w-[2rem] px-1.5"
                    >
                      <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>

                    <button
                      type="button"
                      disabled={mutating}
                      onClick={() => void handleRemove(absIndex)}
                      aria-label={`Remove ${track.title} from queue`}
                      title="Remove Track"
                      className="hifi-btn hifi-btn-danger min-h-[2rem] min-w-[2rem] px-1.5"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </section>

      <ConfirmDialog
        open={clearConfirmOpen}
        title="Clear Playback Cue Sheet?"
        description={`This will stop playback and remove all ${totalTracks} tracks from ${activePlayer?.name ?? 'the active speaker zone'}.`}
        confirmLabel="Clear Queue"
        cancelLabel="Keep Queue"
        variant="danger"
        onConfirm={() => {
          void runLockedMutation(async () => {
            await clearQueue();
            setCustomWindowStart(null);
            setCustomTracks([]);
          });
        }}
        onClose={() => setClearConfirmOpen(false)}
      />
    </div>
  );
};
