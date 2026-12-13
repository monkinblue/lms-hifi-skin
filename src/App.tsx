import React, { useCallback, useEffect, useState } from 'react';
import { Disc3, Library, ListMusic, Speaker, Wrench } from 'lucide-react';
import {
  ConnectionBanner,
  HiFiHeaderBar,
  HiFiSettingsDialog,
  HiFiTransportBar,
  ToastAnnouncer,
  type DeckTabId,
} from '@/components/deck';
import { HiFiChassisShell, HiFiScreensaver, WarmupOverlay } from '@/components/hifi';
import { playLatchDetentClick } from '@/lms/hifiAudio';
import { LmsProvider, useLms, usePlaybackClockGetter } from '@/state';
import {
  CrateVaultView,
  CueSheetView,
  ReceiverDeckView,
  ServiceBayView,
  ZoneMatrixView,
} from '@/views';

const NAV_TABS: Array<{
  id: DeckTabId;
  shortLabel: string;
  fullLabel: string;
  keyHint: string;
  icon: React.ReactNode;
}> = [
  {
    id: 'deck',
    shortLabel: 'DECK',
    fullLabel: 'Deck',
    keyHint: '1',
    icon: <Disc3 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />,
  },
  {
    id: 'vault',
    shortLabel: 'VAULT',
    fullLabel: 'Vault',
    keyHint: '2',
    icon: <Library className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />,
  },
  {
    id: 'zones',
    shortLabel: 'ZONES',
    fullLabel: 'Zones',
    keyHint: '3',
    icon: <Speaker className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />,
  },
  {
    id: 'queue',
    shortLabel: 'QUEUE',
    fullLabel: 'Queue',
    keyHint: '4',
    icon: <ListMusic className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />,
  },
  {
    id: 'bay',
    shortLabel: 'BAY',
    fullLabel: 'Service Bay',
    keyHint: '5',
    icon: <Wrench className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />,
  },
];

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (target.isContentEditable) return true;
  return Boolean(target.closest('[contenteditable="true"]'));
}

const ReceiverShell: React.FC = () => {
  const {
    connectionStatus,
    status,
    activePlayer,
    activeGroup,
    preferences,
    updatePreferences,
    playbackControl,
    seek,
    setMute,
    setGroupMute,
    warmupActive,
    setWarmupActive,
    screensaverActive,
    engageScreensaver,
    dismissScreensaver,
    toasts,
    dismissToast,
  } = useLms();

  // Stable ref-backed elapsed getter — ZERO 4 Hz re-renders or keydown rebinds in App!
  const getElapsedTime = usePlaybackClockGetter();

  const [activeTab, setActiveTab] = useState<DeckTabId>('deck');
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const [scrubPreview, setScrubPreview] = useState<{ active: boolean; seconds: number }>({
    active: false,
    seconds: 0,
  });

  const handleScrubChange = useCallback((isScrubbing: boolean, previewSeconds: number) => {
    setScrubPreview({ active: isScrubbing, seconds: previewSeconds });
  }, []);

  // Opt-in synchronous metallic detent clicks on `.hifi-btn-latch` pushes (iOS Safari gesture safe)
  useEffect(() => {
    if (!preferences.relayAcoustics || typeof document === 'undefined') return;
    const onLatchClick = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof HTMLElement)) return;
      const latchBtn = target.closest('.hifi-btn-latch');
      if (latchBtn && !(latchBtn as HTMLButtonElement).disabled) {
        playLatchDetentClick();
      }
    };
    document.addEventListener('click', onLatchClick, { capture: true });
    return () => document.removeEventListener('click', onLatchClick, { capture: true });
  }, [preferences.relayAcoustics]);

  // Guarded global keyboard shortcuts (never rebinds at 4 Hz!)
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (screensaverActive || warmupActive || settingsOpen) return;
      if (typeof document !== 'undefined' && document.querySelector('dialog[open]')) {
        return;
      }
      if (isEditableElement(event.target)) return;

      const key = event.key;
      const targetEl = event.target instanceof HTMLElement ? event.target : null;

      if (key === ' ' || event.code === 'Space') {
        if (event.repeat) return;
        // Do not hijack Space when focused inside any interactive control or tab
        if (targetEl?.closest('button, a, summary, [role="button"], [role="tab"]')) {
          return;
        }
        if (!activePlayer) return;
        event.preventDefault();
        void playbackControl('toggle');
        return;
      }

      if (key === 'ArrowLeft') {
        if (targetEl?.closest('[role="tab"]')) return;
        const dur = status?.duration ?? 0;
        if (activePlayer && status && dur > 0) {
          event.preventDefault();
          void seek(Math.max(0, getElapsedTime() - 10));
        }
        return;
      }

      if (key === 'ArrowRight') {
        if (targetEl?.closest('[role="tab"]')) return;
        const dur = status?.duration ?? 0;
        if (activePlayer && status && dur > 0) {
          event.preventDefault();
          void seek(Math.min(dur, getElapsedTime() + 10));
        }
        return;
      }

      if (key === 'm' || key === 'M') {
        if (event.repeat || !activePlayer) return;
        event.preventDefault();
        // Group-aware Mute shortcut!
        if (activeGroup?.isGroup) {
          void setGroupMute(
            activeGroup.members.map((m) => m.id),
            !activeGroup.allMuted,
          );
        } else {
          void setMute('toggle');
        }
        return;
      }

      if (key === 's' || key === 'S') {
        if (event.repeat) return;
        event.preventDefault();
        engageScreensaver();
        return;
      }

      if (key === '1') setActiveTab('deck');
      else if (key === '2') setActiveTab('vault');
      else if (key === '3') setActiveTab('zones');
      else if (key === '4') setActiveTab('queue');
      else if (key === '5') setActiveTab('bay');
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeGroup,
    activePlayer,
    engageScreensaver,
    getElapsedTime,
    playbackControl,
    screensaverActive,
    seek,
    setGroupMute,
    setMute,
    settingsOpen,
    status,
    warmupActive,
  ]);

  const statusLedState: 'normal' | 'amber' | 'red' =
    connectionStatus === 'error' ||
    connectionStatus === 'auth_error' ||
    connectionStatus === 'disconnected'
      ? 'red'
      : connectionStatus === 'connecting' || (status && !status.power)
        ? 'amber'
        : 'normal';

  const powerOn = Boolean(status ? status.power : activePlayer ? activePlayer.power : true);
  const stereoLocked = Boolean(
    status?.mode === 'play' && (connectionStatus === 'connected' || connectionStatus === 'demo'),
  );

  return (
    <HiFiChassisShell
      finish={preferences.finish}
      lampColor={preferences.lampColor}
      woodCabinet={preferences.woodCabinet}
      motionEffects={preferences.motionEffects}
      statusLedState={statusLedState}
      powerOn={powerOn}
      stereoLocked={stereoLocked}
    >
      <div className="flex h-full min-h-0 w-full flex-1 flex-col overflow-hidden">
        <HiFiHeaderBar
          onOpenSettings={() => setSettingsOpen(true)}
          onSelectTab={setActiveTab}
        />

        {/* Primary Receiver Section Selector Bank — 5-col grid on < sm for zero clipping at 390px */}
        <nav
          aria-label="Receiver Sections"
          className="hifi-panel-recessed shrink-0 rounded-none border-x-0 border-t-0 px-2 py-1.5 sm:px-5"
        >
          <div className="grid grid-cols-5 gap-1 sm:flex sm:items-center sm:gap-1.5">
            {NAV_TABS.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  aria-current={active ? 'page' : undefined}
                  aria-pressed={active}
                  className="hifi-btn hifi-btn-latch flex min-h-[2.25rem] min-w-0 items-center justify-center gap-1 pl-1.5 pr-1 text-[11px] font-bold tracking-wider uppercase sm:gap-1.5 sm:px-3.5 sm:text-xs"
                >
                  <span className="hidden sm:inline-flex">{tab.icon}</span>
                  <span className="hifi-engraved truncate sm:hidden">{tab.shortLabel}</span>
                  <span className="hifi-engraved hidden sm:inline">{tab.fullLabel}</span>
                  <span
                    className="hifi-mono hidden text-[10px] opacity-60 lg:inline"
                    aria-hidden="true"
                  >
                    [{tab.keyHint}]
                  </span>
                </button>
              );
            })}
          </div>
        </nav>

        <ConnectionBanner />

        <main className="hifi-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-3 sm:px-5 sm:py-4">
          {activeTab === 'deck' && (
            <ReceiverDeckView onNavigate={setActiveTab} scrubPreview={scrubPreview} />
          )}
          {activeTab === 'vault' && <CrateVaultView />}
          {activeTab === 'zones' && <ZoneMatrixView />}
          {activeTab === 'queue' && <CueSheetView />}
          {activeTab === 'bay' && <ServiceBayView />}
        </main>

        <HiFiTransportBar onScrubChange={handleScrubChange} />
      </div>

      <ToastAnnouncer toasts={toasts} onDismiss={dismissToast} />

      <HiFiSettingsDialog
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        onReplayWarmup={() => setWarmupActive(true)}
      />

      <WarmupOverlay
        active={warmupActive}
        finish={preferences.finish}
        lampColor={preferences.lampColor}
        relayAcoustics={preferences.relayAcoustics}
        onComplete={() => setWarmupActive(false)}
        onDisableFuture={() => {
          updatePreferences({ warmupSequence: false });
          setWarmupActive(false);
        }}
      />

      <HiFiScreensaver active={screensaverActive} onDismiss={dismissScreensaver} />
    </HiFiChassisShell>
  );
};

export const App: React.FC = () => (
  <LmsProvider>
    <ReceiverShell />
  </LmsProvider>
);

export default App;
