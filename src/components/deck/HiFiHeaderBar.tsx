import React from 'react';
import {
  Disc3,
  Gauge,
  Link2,
  Moon,
  RefreshCw,
  SlidersHorizontal,
} from 'lucide-react';
import { formatSleepCountdown } from '@/lms/seekInterpolation';
import { useLms, useSleepCountdown } from '@/state';

export type DeckTabId = 'deck' | 'vault' | 'zones' | 'queue' | 'bay';

export interface HiFiHeaderBarProps {
  onOpenSettings: () => void;
  onSelectTab: (tab: DeckTabId) => void;
}

export const HiFiHeaderBar: React.FC<HiFiHeaderBarProps> = ({
  onOpenSettings,
  onSelectTab,
}) => {
  const {
    connectionStatus,
    isDemoMode,
    serverStatus,
    rescanProgress,
    players,
    activePlayerId,
    activeGroup,
    selectPlayer,
    status,
    preferences,
    updatePreferences,
    engageScreensaver,
  } = useLms();

  const isScanning = Boolean(
    serverStatus?.libraryStats.scanning || rescanProgress?.rescanning,
  );
  const scanPct =
    rescanProgress?.percent !== undefined
      ? Math.round(rescanProgress.percent)
      : undefined;
  const sleepRemaining = useSleepCountdown(
    status?.sleepRemainingSec ?? 0,
    status?.updatedAt,
  );

  const jewelColor =
    connectionStatus === 'connected' || connectionStatus === 'demo'
      ? 'stereo'
      : connectionStatus === 'connecting'
        ? 'amber'
        : 'red';

  const linkLabel = isDemoMode
    ? 'DEMO BENCH'
    : connectionStatus === 'connected'
      ? 'LMS LOCK'
      : connectionStatus === 'connecting'
        ? 'LOCKING'
        : connectionStatus === 'auth_error'
          ? 'AUTH REQ'
          : 'OFFLINE';

  const cycleLampColor = () => {
    updatePreferences({
      lampColor: preferences.lampColor === 'blue' ? 'amber' : 'blue',
    });
  };

  return (
    <header className="hifi-panel hifi-safe-top shrink-0 rounded-none border-x-0 border-t-0 px-3 py-2 sm:px-5 sm:py-2.5">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        {/* Engraved Model Badge & Signal Link Jewel */}
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={() => onSelectTab('deck')}
            className="group flex min-w-0 items-center gap-2 text-left focus-visible:outline-2 focus-visible:outline-offset-2"
            aria-label="Return to Receiver Deck"
          >
            <span
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded border border-[var(--hifi-border)] bg-[var(--hifi-surface-recessed,rgba(0,0,0,0.08))]"
              aria-hidden="true"
            >
              <Disc3 className="h-4 w-4 text-[var(--hifi-text)]" />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="hifi-engraved truncate text-base font-bold tracking-[0.14em] text-[var(--hifi-text)] sm:text-lg">
                  SILVERFACE SF-79
                </span>
              </div>
              <p className="hifi-mono hidden text-[10px] tracking-[0.14em] text-[var(--hifi-text-muted)] uppercase md:block">
                {serverStatus?.serverName
                  ? `${serverStatus.serverName} · v${serverStatus.serverVersion || '9'}`
                  : 'SOLID-STATE NETWORK RECEIVER'}
              </p>
            </div>
          </button>

          <div
            className="hifi-badge flex items-center gap-1.5 px-2 py-1 text-[10px] font-semibold tracking-wider uppercase"
            title={
              isDemoMode
                ? 'Audiophile Demo Bench Active'
                : `LMS Link Status: ${connectionStatus}`
            }
          >
            <span
              className="hifi-jewel"
              data-color={jewelColor}
              data-lit="true"
              aria-hidden="true"
            />
            <span className="hifi-mono">{linkLabel}</span>
          </div>
        </div>

        {/* Utility Action Buttons (Right on desktop, wraps cleanly on mobile) */}
        <div className="flex shrink-0 items-center gap-1.5 sm:order-3">
          {isScanning && (
            <button
              type="button"
              onClick={() => onSelectTab('bay')}
              className="hifi-btn hifi-btn-lamp min-h-[2rem] px-2 text-[11px] font-semibold tracking-wider uppercase"
              title="Library rescan in progress — open Service Bay"
            >
              <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              <span className="hifi-mono">
                {scanPct !== undefined ? `SCAN ${scanPct}%` : 'SCANNING'}
              </span>
            </button>
          )}

          {sleepRemaining > 0 && (
            <button
              type="button"
              onClick={() => onSelectTab('bay')}
              className="hifi-btn hifi-btn-lamp min-h-[2rem] px-2 text-[11px] font-semibold tracking-wider uppercase"
              title="Sleep timer armed — open Service Bay"
            >
              <Moon className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hifi-mono">{formatSleepCountdown(sleepRemaining)}</span>
            </button>
          )}

          <button
            type="button"
            onClick={cycleLampColor}
            className="hifi-btn min-h-[2.1rem] px-2.5 text-[11px] font-semibold tracking-wider uppercase"
            title={`Switch dial lamp color (current: ${preferences.lampColor === 'blue' ? 'McIntosh Cyan Blue' : 'Marantz Warm Amber'})`}
            aria-label={`Switch dial lamp color, currently ${preferences.lampColor === 'blue' ? 'Cyan Blue' : 'Warm Amber'}`}
          >
            <span
              className="hifi-jewel"
              data-color="lamp"
              data-lit="true"
              aria-hidden="true"
            />
            <span className="hidden lg:inline">
              {preferences.lampColor === 'blue' ? 'CYAN' : 'AMBER'}
            </span>
          </button>

          <button
            type="button"
            onClick={engageScreensaver}
            className="hifi-btn hifi-btn-lamp min-h-[2.1rem] px-2.5 text-[11px] font-semibold tracking-wider uppercase"
            title="Engage Full-Screen Dual-VU Rack Display (Shortcut: S)"
          >
            <Gauge className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">VU Display</span>
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            className="hifi-btn min-h-[2.1rem] px-2.5 text-[11px] font-semibold tracking-wider uppercase"
            title="Faceplate Finish, Cabinet & System Preferences"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden md:inline">Faceplate / Sys</span>
            <span className="md:hidden">Sys</span>
          </button>
        </div>

        {/* Active Speaker Zone Selector — full width on < sm so names never clip! */}
        <div className="flex basis-full items-center gap-2 sm:order-2 sm:min-w-[13.5rem] sm:flex-1 sm:basis-auto sm:max-w-sm">
          <label
            htmlFor="hifi-active-zone-select"
            className="hifi-engraved shrink-0 text-[11px] font-semibold tracking-wider text-[var(--hifi-text-muted)] uppercase"
          >
            Zone
          </label>
          <select
            id="hifi-active-zone-select"
            aria-label="Active Speaker Zone"
            value={activePlayerId ?? ''}
            onChange={(e) => {
              if (e.target.value) {
                selectPlayer(e.target.value);
              }
            }}
            disabled={players.length === 0}
            className="hifi-input min-h-[2.2rem] min-w-0 flex-1 truncate px-2.5 py-1 text-xs font-medium"
          >
            {players.length === 0 ? (
              <option value="">No speaker zones detected</option>
            ) : (
              players.map((p) => {
                const stateGlyph = !p.connected
                  ? '[OFFLINE] '
                  : p.mode === 'play'
                    ? '▶ '
                    : p.power
                      ? '• '
                      : '○ ';
                return (
                  <option key={p.id} value={p.id}>
                    {stateGlyph}
                    {p.name}
                  </option>
                );
              })
            )}
          </select>

          {activeGroup?.isGroup && (
            <button
              type="button"
              onClick={() => onSelectTab('zones')}
              className="hifi-badge hifi-badge-lamp flex shrink-0 items-center gap-1 px-2 py-1 text-[10px] font-semibold tracking-wider uppercase focus-visible:outline-2 focus-visible:outline-offset-2"
              title={`Synced across ${activeGroup.members.length} speaker zones — open Zone Matrix`}
            >
              <Link2 className="h-3 w-3" aria-hidden="true" />
              <span className="hifi-mono">×{activeGroup.members.length}</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
