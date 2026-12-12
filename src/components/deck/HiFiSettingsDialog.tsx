import React, { useEffect, useId, useRef } from 'react';
import {
  Disc3,
  FlaskConical,
  Gauge,
  Layers,
  Play,
  RadioTower,
  SlidersHorizontal,
  Sparkles,
  Sun,
  X,
  Zap,
} from 'lucide-react';
import type { ChassisFinish, DeckMechanism, LampColor } from '@/lms/types';
import { useLms } from '@/state';

export interface HiFiSettingsDialogProps {
  open: boolean;
  onClose: () => void;
  onReplayWarmup: () => void;
}

const SCREENSAVER_TIMEOUTS: Array<{ label: string; sec: number | null }> = [
  { label: '30S', sec: 30 },
  { label: '60S', sec: 60 },
  { label: '120S', sec: 120 },
  { label: '300S', sec: 300 },
  { label: 'OFF', sec: null },
];

/**
 * Strictly native `<dialog>` for Silverface SF-79 faceplate finish, lamp illumination,
 * walnut cabinet, mechanical deck, motion/warmup, screensaver, and server source controls.
 */
export const HiFiSettingsDialog: React.FC<HiFiSettingsDialogProps> = ({
  open,
  onClose,
  onReplayWarmup,
}) => {
  const {
    preferences,
    updatePreferences,
    isDemoMode,
    serverStatus,
    enableDemoMode,
    disableDemoMode,
    engageScreensaver,
  } = useLms();

  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      if (!dialog.open) {
        dialog.returnValue = '';
        dialog.showModal();
        closeBtnRef.current?.focus();
      }
    } else if (dialog.open) {
      dialog.close('dismiss');
    }
  }, [open]);

  const handleClose = () => {
    const dialog = dialogRef.current;
    if (dialog) {
      dialog.returnValue = '';
    }
    onClose();
  };

  const handleBackdropClick = (event: React.MouseEvent<HTMLDialogElement>) => {
    if (event.target === dialogRef.current) {
      dialogRef.current.close('dismiss');
    }
  };

  const setFinish = (finish: ChassisFinish) => updatePreferences({ finish });
  const setLamp = (lampColor: LampColor) => updatePreferences({ lampColor });
  const setMechanism = (deckMechanism: DeckMechanism) => updatePreferences({ deckMechanism });

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={handleClose}
      onClick={handleBackdropClick}
      className="hifi-dialog w-[min(94vw,38rem)] max-h-[88dvh] p-0"
    >
      <div className="flex max-h-[88dvh] flex-col">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[var(--hifi-border)] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <SlidersHorizontal
              className="h-4 w-4 shrink-0 text-[var(--hifi-lamp-text)]"
              aria-hidden="true"
            />
            <div>
              <h1
                id={titleId}
                className="hifi-engraved text-base font-bold tracking-[0.14em] text-[var(--hifi-text)] uppercase"
              >
                FACEPLATE &amp; SYSTEM PREFERENCES
              </h1>
              <p className="hifi-mono text-[10px] tracking-wider text-[var(--hifi-text-muted)] uppercase">
                SILVERFACE SF-79 // CHASSIS, ILLUMINATION &amp; DECK CONFIG
              </p>
            </div>
          </div>

          <button
            ref={closeBtnRef}
            type="button"
            autoFocus
            onClick={() => dialogRef.current?.close('dismiss')}
            aria-label="Close Faceplate Preferences"
            className="hifi-btn min-h-[2.2rem] min-w-[2.2rem] px-2"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Preferences Body */}
        <div className="hifi-scroll flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain px-5 py-4">
          {/* Chassis Finish */}
          <section className="hifi-panel-recessed rounded-md p-3.5">
            <div className="mb-2.5 flex items-center gap-2">
              <Layers className="h-4 w-4 text-[var(--hifi-text-muted)]" aria-hidden="true" />
              <h2 className="hifi-engraved text-xs font-bold tracking-[0.12em] text-[var(--hifi-text)] uppercase">
                Chassis Finish
              </h2>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                aria-pressed={preferences.finish === 'silverface'}
                onClick={() => setFinish('silverface')}
                className="hifi-btn hifi-btn-latch flex min-h-[3.5rem] items-center justify-start gap-2.5 px-3 py-2 text-left whitespace-normal"
              >
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="hifi-engraved text-xs font-bold tracking-wider uppercase">
                    Silverface Aluminum
                  </span>
                  <span className="font-sans text-[11px] leading-snug font-normal tracking-normal normal-case opacity-85">
                    1970s brushed anodized champagne-silver faceplate
                  </span>
                </span>
              </button>
              <button
                type="button"
                aria-pressed={preferences.finish === 'blackglass'}
                onClick={() => setFinish('blackglass')}
                className="hifi-btn hifi-btn-latch flex min-h-[3.5rem] items-center justify-start gap-2.5 px-3 py-2 text-left whitespace-normal"
              >
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="hifi-engraved text-xs font-bold tracking-wider uppercase">
                    Black Glass Studio
                  </span>
                  <span className="font-sans text-[11px] leading-snug font-normal tracking-normal normal-case opacity-85">
                    Obsidian glass-face console with machined accents
                  </span>
                </span>
              </button>
            </div>
          </section>

          {/* Dial & Meter Lamps */}
          <section className="hifi-panel-recessed rounded-md p-3.5">
            <div className="mb-2.5 flex items-center gap-2">
              <Sun className="h-4 w-4 text-[var(--hifi-text-muted)]" aria-hidden="true" />
              <h2 className="hifi-engraved text-xs font-bold tracking-[0.12em] text-[var(--hifi-text)] uppercase">
                Dial &amp; Meter Lamps
              </h2>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                aria-pressed={preferences.lampColor === 'blue'}
                onClick={() => setLamp('blue')}
                className="hifi-btn hifi-btn-latch flex min-h-[3.5rem] items-center justify-between gap-2.5 px-3 py-2 text-left whitespace-normal"
              >
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="hifi-engraved text-xs font-bold tracking-wider uppercase">
                    McIntosh Cyan Blue
                  </span>
                  <span className="font-sans text-[11px] leading-snug font-normal tracking-normal normal-case opacity-85">
                    Sapphire-cyan edge-lit VU meters &amp; dial
                  </span>
                </span>
                <span
                  className="h-4 w-4 shrink-0 rounded-full border border-white/40"
                  style={{
                    backgroundColor: '#38C6FF',
                    boxShadow: '0 0 10px rgba(56, 198, 255, 0.7)',
                  }}
                  aria-hidden="true"
                />
              </button>
              <button
                type="button"
                aria-pressed={preferences.lampColor === 'amber'}
                onClick={() => setLamp('amber')}
                className="hifi-btn hifi-btn-latch flex min-h-[3.5rem] items-center justify-between gap-2.5 px-3 py-2 text-left whitespace-normal"
              >
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="hifi-engraved text-xs font-bold tracking-wider uppercase">
                    Marantz Warm Amber
                  </span>
                  <span className="font-sans text-[11px] leading-snug font-normal tracking-normal normal-case opacity-85">
                    Incandescent golden-amber analog backlighting
                  </span>
                </span>
                <span
                  className="h-4 w-4 shrink-0 rounded-full border border-white/40"
                  style={{
                    backgroundColor: '#FFA834',
                    boxShadow: '0 0 10px rgba(255, 168, 52, 0.7)',
                  }}
                  aria-hidden="true"
                />
              </button>
            </div>
          </section>

          {/* Mechanical Deck + Cabinet + Motion Grid */}
          <section className="hifi-panel-recessed rounded-md p-3.5">
            <div className="mb-2.5 flex items-center gap-2">
              <Disc3 className="h-4 w-4 text-[var(--hifi-text-muted)]" aria-hidden="true" />
              <h2 className="hifi-engraved text-xs font-bold tracking-[0.12em] text-[var(--hifi-text)] uppercase">
                Mechanical Deck &amp; Hardware Frame
              </h2>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                aria-pressed={preferences.deckMechanism === 'vinyl'}
                onClick={() => setMechanism('vinyl')}
                className="hifi-btn hifi-btn-latch min-h-[2.6rem] justify-between px-3 text-xs font-semibold tracking-wider uppercase"
              >
                <span>Vinyl Turntable</span>
                <span className="hifi-mono text-[10px] opacity-75">33⅓ RPM</span>
              </button>
              <button
                type="button"
                aria-pressed={preferences.deckMechanism === 'reel'}
                onClick={() => setMechanism('reel')}
                className="hifi-btn hifi-btn-latch min-h-[2.6rem] justify-between px-3 text-xs font-semibold tracking-wider uppercase"
              >
                <span>Open-Reel Aluminum</span>
                <span className="hifi-mono text-[10px] opacity-75">NAB 10.5&quot;</span>
              </button>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                aria-pressed={preferences.woodCabinet}
                onClick={() => updatePreferences({ woodCabinet: !preferences.woodCabinet })}
                className="hifi-btn hifi-btn-latch min-h-[2.6rem] justify-between px-3 text-left text-xs font-semibold tracking-wider uppercase whitespace-normal"
              >
                <span className="min-w-0 flex-1">Oiled Walnut Wood Cabinet</span>
                <span className="hifi-mono shrink-0 text-[10px]">
                  {preferences.woodCabinet ? 'ON' : 'OFF'}
                </span>
              </button>

              <button
                type="button"
                aria-pressed={preferences.motionEffects}
                onClick={() =>
                  updatePreferences({ motionEffects: !preferences.motionEffects })
                }
                className="hifi-btn hifi-btn-latch min-h-[2.6rem] justify-between px-3 text-left text-xs font-semibold tracking-wider uppercase whitespace-normal"
              >
                <span className="flex min-w-0 flex-1 items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Motion &amp; Glass Sheen</span>
                </span>
                <span className="hifi-mono shrink-0 text-[10px]">
                  {preferences.motionEffects ? 'ON' : 'OFF'}
                </span>
              </button>
            </div>
          </section>

          {/* Power-On Relay Warmup */}
          <section className="hifi-panel-recessed rounded-md p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Zap className="h-4 w-4 text-[var(--hifi-text-muted)]" aria-hidden="true" />
                <div>
                  <h2 className="hifi-engraved text-xs font-bold tracking-[0.12em] text-[var(--hifi-text)] uppercase">
                    Power-On Relay Warmup
                  </h2>
                  <p className="text-[11px] text-[var(--hifi-text-muted)]">
                    Brief skippable lamp &amp; speaker protection relay click on startup
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-pressed={preferences.warmupSequence}
                  onClick={() =>
                    updatePreferences({ warmupSequence: !preferences.warmupSequence })
                  }
                  className="hifi-btn hifi-btn-latch min-h-[2.2rem] px-3 text-xs font-semibold tracking-wider uppercase"
                >
                  {preferences.warmupSequence ? 'Enabled' : 'Disabled'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    dialogRef.current?.close('dismiss');
                    onReplayWarmup();
                  }}
                  className="hifi-btn min-h-[2.2rem] px-3 text-xs font-semibold tracking-wider uppercase"
                >
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Replay Warmup</span>
                </button>
              </div>
            </div>
          </section>

          {/* Ambient Dual-VU Screensaver */}
          <section className="hifi-panel-recessed rounded-md p-3.5">
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Gauge className="h-4 w-4 text-[var(--hifi-text-muted)]" aria-hidden="true" />
                <div>
                  <h2 className="hifi-engraved text-xs font-bold tracking-[0.12em] text-[var(--hifi-text)] uppercase">
                    Ambient Dual-VU Screensaver
                  </h2>
                  <p className="text-[11px] text-[var(--hifi-text-muted)]">
                    Auto-engages full-viewport glowing glass VU rack display while playing
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  dialogRef.current?.close('dismiss');
                  engageScreensaver();
                }}
                className="hifi-btn hifi-btn-lamp min-h-[2.2rem] px-3 text-xs font-semibold tracking-wider uppercase"
              >
                <Gauge className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Enter VU Display</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                aria-pressed={preferences.screensaverEnabled}
                onClick={() =>
                  updatePreferences({
                    screensaverEnabled: !preferences.screensaverEnabled,
                  })
                }
                className="hifi-btn hifi-btn-latch min-h-[2.1rem] px-2.5 text-xs font-semibold tracking-wider uppercase"
              >
                Auto: {preferences.screensaverEnabled ? 'ON' : 'OFF'}
              </button>

              {SCREENSAVER_TIMEOUTS.map((opt) => {
                const isSelected =
                  opt.sec === null
                    ? !preferences.screensaverEnabled
                    : preferences.screensaverEnabled &&
                      preferences.screensaverTimeoutSec === opt.sec;
                return (
                  <button
                    key={opt.label}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => {
                      if (opt.sec === null) {
                        updatePreferences({ screensaverEnabled: false });
                      } else {
                        updatePreferences({
                          screensaverEnabled: true,
                          screensaverTimeoutSec: opt.sec,
                        });
                      }
                    }}
                    className="hifi-btn hifi-btn-latch hifi-mono min-h-[2.1rem] px-2.5 text-xs font-semibold"
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Server Source */}
          <section className="hifi-panel-recessed rounded-md p-3.5">
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <RadioTower className="h-4 w-4 text-[var(--hifi-text-muted)]" aria-hidden="true" />
                <h2 className="hifi-engraved text-xs font-bold tracking-[0.12em] text-[var(--hifi-text)] uppercase">
                  Server Signal Source
                </h2>
              </div>
              {serverStatus && (
                <span className="hifi-mono text-[11px] text-[var(--hifi-text-muted)]">
                  {serverStatus.serverName} v{serverStatus.serverVersion}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                aria-pressed={!isDemoMode}
                onClick={disableDemoMode}
                className="hifi-btn hifi-btn-latch min-h-[3.2rem] justify-start gap-2.5 px-3 py-2 text-left text-xs font-semibold tracking-wider uppercase whitespace-normal"
              >
                <RadioTower className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="hifi-engraved block">Live LMS Server</span>
                  <span className="block font-sans text-[11px] leading-snug font-normal tracking-normal normal-case opacity-85">
                    Same-origin /jsonrpc.js
                  </span>
                </span>
              </button>

              <button
                type="button"
                aria-pressed={isDemoMode}
                onClick={enableDemoMode}
                className="hifi-btn hifi-btn-latch min-h-[3.2rem] justify-start gap-2.5 px-3 py-2 text-left text-xs font-semibold tracking-wider uppercase whitespace-normal"
              >
                <FlaskConical className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="hifi-engraved block">Audiophile Demo Bench</span>
                  <span className="block font-sans text-[11px] leading-snug font-normal tracking-normal normal-case opacity-85">
                    4 simulated Hi-Res speaker zones
                  </span>
                </span>
              </button>
            </div>
          </section>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-2 border-t border-[var(--hifi-border)] px-5 py-3">
          <span className="hifi-mono text-[10px] text-[var(--hifi-text-muted)]">
            KEYS: SPACE · ←/→ · M · S · 1–5
          </span>
          <button
            type="button"
            onClick={() => dialogRef.current?.close('dismiss')}
            className="hifi-btn hifi-btn-primary min-h-[2.25rem] px-4 text-xs font-semibold tracking-wider uppercase"
          >
            Done
          </button>
        </div>
      </div>
    </dialog>
  );
};
