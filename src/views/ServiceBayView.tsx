import React, { useState } from 'react';
import {
  Activity,
  Database,
  Moon,
  Power,
  RefreshCw,
  ScrollText,
  Send,
  Square,
  Terminal,
  Trash2,
  Wrench,
} from 'lucide-react';
import { ConfirmDialog } from '@/components/deck';
import { formatLibraryDuration, formatSleepCountdown } from '@/lms/seekInterpolation';
import { useLms } from '@/state';

const SLEEP_PRESETS = [15, 30, 45, 60, 90];

const CLI_MACROS = [
  { label: 'serverstatus', cmd: 'serverstatus 0 20' },
  { label: 'status', cmd: 'status - 1 tags:adlt' },
  { label: 'players', cmd: 'players 0 20' },
  { label: 'rescanprogress', cmd: 'rescanprogress' },
  { label: 'sync ?', cmd: 'sync ?' },
  { label: 'mixer volume ?', cmd: 'mixer volume ?' },
  { label: 'total albums', cmd: 'info total albums ?' },
];

function formatClockTime(epochMs: number): string {
  try {
    return new Date(epochMs).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
  } catch {
    return '--:--:--';
  }
}

export const ServiceBayView: React.FC = () => {
  const {
    serverStatus,
    rescanProgress,
    status,
    activePlayer,
    refreshNow,
    triggerRescan,
    abortRescan,
    setSleepTimer,
    setPower,
    cliHistory,
    executeCli,
    clearCliHistory,
    statusLogs,
    clearStatusLogs,
  } = useLms();

  const [wipeConfirmOpen, setWipeConfirmOpen] = useState<boolean>(false);
  const [customSleepMin, setCustomSleepMin] = useState<string>('20');
  const [cliInput, setCliInput] = useState<string>('');
  const [cliBusy, setCliBusy] = useState<boolean>(false);
  const [historyCursor, setHistoryCursor] = useState<number>(-1);

  const stats = serverStatus?.libraryStats;
  const isScanning = Boolean(stats?.scanning || rescanProgress?.rescanning);
  const sleepRemaining = status?.sleepRemainingSec ?? 0;
  const powerOn = Boolean(status?.power ?? activePlayer?.power);

  const runCliCommand = async (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed || cliBusy) return;
    setCliBusy(true);
    try {
      await executeCli(trimmed);
      setCliInput('');
      setHistoryCursor(-1);
    } finally {
      setCliBusy(false);
    }
  };

  const handleCliKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (cliHistory.length === 0) return;
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      const nextCursor =
        historyCursor === -1
          ? cliHistory.length - 1
          : Math.max(0, historyCursor - 1);
      setHistoryCursor(nextCursor);
      setCliInput(cliHistory[nextCursor]?.rawInput ?? '');
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (historyCursor === -1) return;
      if (historyCursor >= cliHistory.length - 1) {
        setHistoryCursor(-1);
        setCliInput('');
      } else {
        const nextCursor = historyCursor + 1;
        setHistoryCursor(nextCursor);
        setCliInput(cliHistory[nextCursor]?.rawInput ?? '');
      }
    }
  };

  const handleCustomSleepSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const mins = Number(customSleepMin);
    if (!Number.isFinite(mins) || mins <= 0) return;
    void setSleepTimer(Math.round(mins * 60));
  };

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-4">
      {/* Recessed Flip-Down Calibration Bay Header */}
      <section
        aria-label="Service Bay Header"
        className="hifi-panel flex flex-wrap items-center justify-between gap-3 rounded-md p-3.5"
      >
        <div className="flex items-center gap-2.5">
          <div
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded border border-[var(--hifi-border)] bg-[var(--hifi-surface-recessed,rgba(0,0,0,0.08))]"
            aria-hidden="true"
          >
            <Wrench className="h-4 w-4 text-[var(--hifi-lamp-text)]" />
          </div>
          <div>
            <h1 className="hifi-engraved text-sm font-bold tracking-[0.16em] text-[var(--hifi-text)] uppercase">
              CALIBRATION &amp; SERVICE BAY
            </h1>
            <p className="hifi-mono text-[11px] text-[var(--hifi-text-muted)]">
              {serverStatus
                ? `${serverStatus.serverName} v${serverStatus.serverVersion || '?'} · UUID ${serverStatus.serverUuid.slice(0, 12)}`
                : 'SERVER TELEMETRY STANDBY'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void refreshNow()}
          className="hifi-btn min-h-[2.2rem] px-3 text-xs font-semibold tracking-wider uppercase"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Refresh Telemetry</span>
        </button>
      </section>

      {/* Top Row: Library Diagnostics + Sleep Timer & Power Relay */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Library Stats & Rescan Bank */}
        <section
          aria-label="Library Database and Rescan Controls"
          className="hifi-panel flex flex-col gap-3.5 rounded-md p-3.5 lg:col-span-7"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Database className="h-4 w-4 text-[var(--hifi-lamp-text)]" aria-hidden="true" />
              <h2 className="hifi-engraved text-xs font-bold tracking-[0.14em] text-[var(--hifi-text)] uppercase">
                LIBRARY INDEX &amp; RESCAN CALIBRATION
              </h2>
            </div>
            <span
              className={
                isScanning
                  ? 'hifi-badge hifi-badge-lamp hifi-mono px-2 py-0.5 text-[10px]'
                  : 'hifi-badge hifi-mono px-2 py-0.5 text-[10px]'
              }
            >
              {isScanning ? 'RESCAN ACTIVE' : 'INDEX IDLE'}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {[
              { label: 'TRACKS', value: stats ? stats.totalTracks.toLocaleString() : '---' },
              { label: 'ALBUMS', value: stats ? stats.totalAlbums.toLocaleString() : '---' },
              { label: 'ARTISTS', value: stats ? stats.totalArtists.toLocaleString() : '---' },
              { label: 'GENRES', value: stats ? stats.totalGenres.toLocaleString() : '---' },
              {
                label: 'RUNTIME',
                value: stats ? formatLibraryDuration(stats.totalDuration) : '---',
              },
            ].map((cell) => (
              <div
                key={cell.label}
                className="hifi-panel-recessed rounded px-2.5 py-2 text-center"
              >
                <div className="hifi-engraved text-[10px] font-semibold tracking-wider text-[var(--hifi-text-muted)] uppercase">
                  {cell.label}
                </div>
                <div className="hifi-mono mt-0.5 text-sm font-bold text-[var(--hifi-text)]">
                  {cell.value}
                </div>
              </div>
            ))}
          </div>

          {/* Rescan Action Buttons */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isScanning}
              onClick={() => void triggerRescan('rescan')}
              className="hifi-btn hifi-btn-primary min-h-[2.25rem] px-3 text-xs font-semibold tracking-wider uppercase"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Incremental Rescan</span>
            </button>

            <button
              type="button"
              disabled={isScanning}
              onClick={() => setWipeConfirmOpen(true)}
              className="hifi-btn hifi-btn-danger min-h-[2.25rem] px-3 text-xs font-semibold tracking-wider uppercase"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Wipe &amp; Full Rescan</span>
            </button>

            <button
              type="button"
              disabled={!isScanning}
              onClick={() => void abortRescan()}
              className="hifi-btn min-h-[2.25rem] px-3 text-xs font-semibold tracking-wider uppercase"
            >
              <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
              <span>Abort Scan</span>
            </button>
          </div>

          {/* Live Rescan Progress Gauges */}
          <div className="hifi-glass-bay rounded-md p-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="hifi-engraved font-bold tracking-wider text-slate-300 uppercase">
                SCANNER TELEMETRY
              </span>
              <span className="hifi-mono text-[11px] text-[var(--hifi-lamp-bright,var(--hifi-lamp))]">
                {isScanning
                  ? `${rescanProgress?.activeStep || stats?.scanProgress || 'Scanning library'}${
                      rescanProgress?.totalTime ? ` · ${rescanProgress.totalTime}` : ''
                    }`
                  : 'READY — NO ACTIVE SCAN'}
              </span>
            </div>

            {isScanning && (
              <div className="mt-2.5 flex flex-col gap-2">
                <div>
                  <div className="mb-1 flex justify-between text-[11px] text-slate-300">
                    <span className="hifi-mono">OVERALL</span>
                    <span className="hifi-mono font-semibold">
                      {Math.round(rescanProgress?.percent ?? 0)}%
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded bg-white/10">
                    <div
                      className="h-full rounded transition-all duration-300"
                      style={{
                        width: `${Math.max(4, Math.min(100, rescanProgress?.percent ?? 10))}%`,
                        backgroundColor: 'var(--hifi-lamp)',
                      }}
                    />
                  </div>
                </div>

                {rescanProgress?.steps.map((step) => (
                  <div key={step.name}>
                    <div className="mb-0.5 flex justify-between text-[10px] text-slate-300">
                      <span className="hifi-mono truncate">{step.name}</span>
                      <span className="hifi-mono">
                        {step.done !== undefined && step.total !== undefined
                          ? `${step.done}/${step.total} (${Math.round(step.progress)}%)`
                          : `${Math.round(step.progress)}%`}
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded bg-white/10">
                      <div
                        className="h-full rounded"
                        style={{
                          width: `${Math.max(0, Math.min(100, step.progress))}%`,
                          backgroundColor: 'var(--hifi-lamp-bright, var(--hifi-lamp))',
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Sleep Timer & Active Power Relay */}
        <section
          aria-label="Sleep Timer and Power Relay"
          className="hifi-panel flex flex-col justify-between gap-3.5 rounded-md p-3.5 lg:col-span-5"
        >
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Moon className="h-4 w-4 text-[var(--hifi-lamp-text)]" aria-hidden="true" />
                <h2 className="hifi-engraved text-xs font-bold tracking-[0.14em] text-[var(--hifi-text)] uppercase">
                  AUTO-STANDBY &amp; POWER RELAY
                </h2>
              </div>
              <span className="hifi-mono text-[11px] text-[var(--hifi-text-muted)]">
                {activePlayer?.name ?? 'NO ZONE'}
              </span>
            </div>

            {/* Countdown Glass Display */}
            <div className="hifi-glass-bay flex items-center justify-between rounded-md px-3.5 py-2.5">
              <div>
                <div className="hifi-engraved text-[10px] font-semibold tracking-[0.14em] text-slate-400 uppercase">
                  SLEEP COUNTDOWN
                </div>
                <div className="hifi-mono text-xl font-bold text-[var(--hifi-lamp-bright,var(--hifi-lamp))]">
                  {formatSleepCountdown(sleepRemaining)}
                </div>
              </div>
              <button
                type="button"
                disabled={!activePlayer || sleepRemaining <= 0}
                onClick={() => void setSleepTimer(0)}
                className="hifi-btn hifi-btn-danger min-h-[2.1rem] px-3 text-[11px] font-semibold uppercase"
              >
                Cancel Sleep
              </button>
            </div>

            {/* Quick Presets */}
            <div className="flex flex-wrap gap-1.5">
              {SLEEP_PRESETS.map((mins) => (
                <button
                  key={mins}
                  type="button"
                  disabled={!activePlayer}
                  onClick={() => void setSleepTimer(mins * 60)}
                  className="hifi-btn hifi-mono min-h-[2.1rem] flex-1 px-2 text-xs font-semibold"
                >
                  {mins}M
                </button>
              ))}
            </div>

            {/* Custom Minutes Form */}
            <form onSubmit={handleCustomSleepSubmit} className="flex items-center gap-2">
              <input
                type="number"
                min={1}
                max={480}
                value={customSleepMin}
                onChange={(e) => setCustomSleepMin(e.target.value)}
                aria-label="Custom sleep timer minutes"
                disabled={!activePlayer}
                className="hifi-input hifi-mono min-h-[2.2rem] w-24 px-2.5 text-xs"
              />
              <span className="text-xs text-[var(--hifi-text-muted)]">minutes</span>
              <button
                type="submit"
                disabled={!activePlayer}
                className="hifi-btn min-h-[2.2rem] px-3 text-xs font-semibold tracking-wider uppercase"
              >
                Arm Timer
              </button>
            </form>
          </div>

          {/* Zone Main Power Relay Toggle */}
          <div className="hifi-panel-recessed flex items-center justify-between gap-2 rounded-md p-3">
            <div>
              <div className="hifi-engraved text-xs font-bold tracking-wider text-[var(--hifi-text)] uppercase">
                ACTIVE ZONE POWER RELAY
              </div>
              <p className="hifi-mono text-[11px] text-[var(--hifi-text-muted)]">
                STATE: {powerOn ? 'ENERGIZED (ON)' : 'STANDBY (OFF)'}
              </p>
            </div>
            <button
              type="button"
              disabled={!activePlayer}
              aria-pressed={powerOn}
              onClick={() => void setPower(!powerOn)}
              className={
                powerOn
                  ? 'hifi-btn hifi-btn-lamp min-h-[2.3rem] px-3.5 text-xs font-bold tracking-wider uppercase'
                  : 'hifi-btn min-h-[2.3rem] px-3.5 text-xs font-bold tracking-wider uppercase'
              }
            >
              <Power className="h-4 w-4" aria-hidden="true" />
              <span>{powerOn ? 'Power Off' : 'Power On'}</span>
            </button>
          </div>
        </section>
      </div>

      {/* Live LMS CLI / JSON-RPC Diagnostic Console */}
      <section
        aria-label="Live LMS CLI Diagnostic Console"
        className="hifi-panel flex flex-col gap-3 rounded-md p-3.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Terminal className="h-4 w-4 text-[var(--hifi-lamp-text)]" aria-hidden="true" />
            <h2 className="hifi-engraved text-xs font-bold tracking-[0.14em] text-[var(--hifi-text)] uppercase">
              LMS CLI / JSON-RPC DIAGNOSTIC CONSOLE
            </h2>
          </div>
          <button
            type="button"
            disabled={cliHistory.length === 0}
            onClick={clearCliHistory}
            className="hifi-btn min-h-[1.95rem] px-2.5 text-[11px] font-semibold uppercase"
          >
            Clear Output
          </button>
        </div>

        {/* Telemetry Macro Chips */}
        <div className="flex flex-wrap items-center gap-1.5">
          {CLI_MACROS.map((macro) => (
            <button
              key={macro.cmd}
              type="button"
              onClick={() => void runCliCommand(macro.cmd)}
              disabled={cliBusy}
              className="hifi-btn hifi-mono min-h-[1.9rem] px-2.5 text-[11px]"
              title={`Execute: ${macro.cmd}`}
            >
              {macro.label}
            </button>
          ))}
        </div>

        {/* Command Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runCliCommand(cliInput);
          }}
          className="flex flex-wrap items-center gap-2"
        >
          <input
            type="text"
            value={cliInput}
            onChange={(e) => setCliInput(e.target.value)}
            onKeyDown={handleCliKeyDown}
            aria-label="LMS CLI command input"
            placeholder="Enter LMS CLI command (e.g. serverstatus 0 10, mixer volume +5) — Up/Down for history"
            className="hifi-input hifi-mono min-h-[2.4rem] min-w-[14rem] flex-1 px-3 text-xs"
          />
          <button
            type="submit"
            disabled={cliBusy || cliInput.trim().length === 0}
            className="hifi-btn hifi-btn-lamp min-h-[2.4rem] px-4 text-xs font-semibold tracking-wider uppercase"
          >
            <Send className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{cliBusy ? 'Running...' : 'Execute'}</span>
          </button>
        </form>

        {/* Recessed Dark-Glass Diagnostic Transcript */}
        <div className="hifi-glass-bay hifi-scroll max-h-80 overflow-y-auto overscroll-contain rounded-md p-3">
          {cliHistory.length === 0 ? (
            <p className="hifi-mono text-xs text-slate-400">
              &gt; Diagnostic console ready. Click a telemetry macro above or type any LMS
              JSON-RPC CLI command.
            </p>
          ) : (
            <div className="flex flex-col gap-3">
              {[...cliHistory].reverse().map((entry) => (
                <div
                  key={entry.id}
                  className="rounded border border-white/10 bg-black/35 p-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={
                          entry.ok
                            ? 'hifi-badge hifi-badge-lamp hifi-mono px-1.5 py-0 text-[10px]'
                            : 'hifi-badge hifi-badge-danger hifi-mono px-1.5 py-0 text-[10px]'
                        }
                      >
                        {entry.ok ? 'OK' : 'ERR'}
                      </span>
                      <code className="hifi-mono font-semibold text-slate-100">
                        {entry.rawInput}
                      </code>
                    </div>
                    <span className="hifi-mono text-[10px] text-slate-400">
                      {formatClockTime(entry.timestamp)} · {entry.durationMs}ms
                      {entry.playerId ? ` · ${entry.playerId}` : ''}
                    </span>
                  </div>

                  <pre className="hifi-mono hifi-scroll mt-2 max-h-44 overflow-auto whitespace-pre-wrap break-all text-[11px] leading-relaxed text-slate-200">
                    {entry.ok
                      ? JSON.stringify(entry.result ?? {}, null, 2)
                      : entry.error ?? 'Unknown error'}
                  </pre>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* System Event Log */}
      <section
        aria-label="System Event Log"
        className="hifi-panel flex flex-col gap-3 rounded-md p-3.5"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ScrollText className="h-4 w-4 text-[var(--hifi-text-muted)]" aria-hidden="true" />
            <h2 className="hifi-engraved text-xs font-bold tracking-[0.14em] text-[var(--hifi-text)] uppercase">
              SYSTEM EVENT LOG
            </h2>
            <span className="hifi-badge hifi-mono px-1.5 py-0.5 text-[10px]">
              {statusLogs.length}
            </span>
          </div>
          <button
            type="button"
            disabled={statusLogs.length === 0}
            onClick={clearStatusLogs}
            className="hifi-btn min-h-[1.95rem] px-2.5 text-[11px] font-semibold uppercase"
          >
            Clear Log
          </button>
        </div>

        <div className="hifi-panel-recessed hifi-scroll max-h-56 overflow-y-auto overscroll-contain rounded-md p-2.5">
          {statusLogs.length === 0 ? (
            <div className="flex items-center justify-center gap-2 py-4 text-xs text-[var(--hifi-text-muted)]">
              <Activity className="h-3.5 w-3.5" aria-hidden="true" />
              <span>No system events recorded yet.</span>
            </div>
          ) : (
            <ul className="flex flex-col gap-1.5">
              {[...statusLogs].reverse().map((log) => (
                <li
                  key={log.id}
                  className="flex flex-wrap items-baseline gap-2 border-b border-[var(--hifi-border)] pb-1 text-xs last:border-b-0 last:pb-0"
                >
                  <span className="hifi-mono shrink-0 text-[10px] text-[var(--hifi-text-muted)]">
                    {formatClockTime(log.timestamp)}
                  </span>
                  <span
                    className={`hifi-mono shrink-0 rounded px-1.5 py-0 text-[10px] font-bold uppercase ${
                      log.level === 'error'
                        ? 'hifi-badge hifi-badge-danger'
                        : log.level === 'success'
                          ? 'hifi-badge hifi-badge-lamp'
                          : 'hifi-badge'
                    }`}
                  >
                    {log.source}
                  </span>
                  <span className="min-w-0 flex-1 text-[var(--hifi-text)]">{log.message}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <ConfirmDialog
        open={wipeConfirmOpen}
        title="Wipe & Rebuild Full LMS Library?"
        description="This clears the Lyrion Music Server database cache and performs a complete media rescan from scratch. Playback metadata and browsing may be incomplete until the scan finishes."
        confirmLabel="Wipe & Full Rescan"
        cancelLabel="Cancel"
        variant="danger"
        onConfirm={() => void triggerRescan('wipecache')}
        onClose={() => setWipeConfirmOpen(false)}
      />
    </div>
  );
};
